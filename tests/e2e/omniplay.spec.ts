import { test, expect, Page } from '@playwright/test';

async function dismissNameModalIfVisible(page: Page) {
  const skipBtn = page.getByRole('button', { name: /skip/i }).first();
  try {
    await skipBtn.waitFor({ state: 'visible', timeout: 3000 });
    await skipBtn.click();
    await expect(skipBtn).toBeHidden({ timeout: 4000 });
  } catch {
    // Modal not displayed
  }
}

test.describe('IRAYA 3D - Automated E2E Suite', () => {
  test('loads 3D world cleanly, toggles City Map, and fast-travels', async ({ page }, testInfo) => {
    const isTouchDevice = testInfo.project.use.hasTouch === true;
    const isCompactPhone = (page.viewportSize()?.width ?? 1280) < 640;
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await dismissNameModalIfVisible(page);

    // 3D WebGL canvas should be mounted and sized
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(300);
    expect(box!.height).toBeGreaterThan(300);

    if (!isTouchDevice) {
      // Desktop Fast Travel dock should be visible
      await expect(page.getByText('Scenic Highway')).toBeVisible();
      await page.waitForTimeout(400);

      // Open & close City Map via [M] key and verify real city map labels + civic landmarks
      await page.keyboard.press('KeyM');
      await expect(page.getByText('IRAYA CITY GPS MAP')).toBeVisible();
      await expect(page.getByText(/Tic-Tac-Toe \(/i)).toBeVisible();
      await expect(page.getByText(/Connect 4 \(/i)).toBeVisible();
      await expect(page.getByText(/Hospital \(/i)).toBeVisible();
      await page.keyboard.press('Escape');
    } else {
      // Touch devices keep bottom fast-travel strip hidden to avoid control clutter; Map is in the header
      await expect(page.getByText('Scenic Highway')).toBeHidden();
      const mapBtn = isCompactPhone
        ? page.getByTitle('Open Full City Map', { exact: true })
        : page.getByRole('button', { name: /City Map/i });
      await expect(mapBtn).toBeVisible();
      await mapBtn.click();
      await expect(page.getByText('IRAYA CITY GPS MAP')).toBeVisible();
      await expect(page.getByText(/Tic-Tac-Toe \(/i)).toBeVisible();
      await page.keyboard.press('Escape');
    }

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join('\n')}`).toEqual([]);
  });

  test('desktop driving, autodrive [C], and manual steering override', async ({ page }, testInfo) => {
    test.skip(testInfo.project.use.hasTouch === true, 'Desktop non-touch keyboard driving test');
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await dismissNameModalIfVisible(page);
    await expect(page.locator('canvas').first()).toBeVisible();

    // Teleport to Scenic Highway where the player car is nearby or walk/press F
    await page.getByText('Scenic Highway').click();
    await page.waitForTimeout(400);

    // Drive Car button or [F] if near car
    const driveBtn = page.getByRole('button', { name: /Drive (Car|Apex|Volt|Titan|Interceptor)/i }).first();
    if (await driveBtn.isEnabled({ timeout: 1500 }).catch(() => false)) {
      await driveBtn.click();
    } else {
      await page.keyboard.press('KeyF');
    }

    // If driving started, verify Autodrive toggle [C] and manual steering keys
    const exitBtn = page.getByRole('button', { name: /Exit Car/i });
    if (await exitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await page.keyboard.press('KeyC');
      await expect(page.getByText('AUTODRIVE ACTIVE [C]')).toBeVisible();

      // Hold A then D to verify manual steering override does not crash or hang
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(250);
      await page.keyboard.up('KeyA');

      await page.keyboard.down('KeyD');
      await page.waitForTimeout(250);
      await page.keyboard.up('KeyD');

      // Toggle autodrive off and exit car
      await page.keyboard.press('KeyC');
      await expect(page.getByText('AUTODRIVE ACTIVE [C]')).toBeHidden();
      await page.keyboard.press('KeyF');
    }

    expect(pageErrors).toEqual([]);
  });

  test('mobile controller renders properly with valid pedal sizes and no overlaps', async ({ page }, testInfo) => {
    test.skip(testInfo.project.use.hasTouch !== true, 'Touch-only controller test');
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await dismissNameModalIfVisible(page);

    // VirtualJoystick base & thumb knob must start centered (within 2px) and clamp inside bounds on drag
    const joystickBase = page.getByTestId('virtual-joystick');
    const joystickKnob = page.getByTestId('virtual-joystick-knob');
    await expect(joystickBase).toBeVisible();
    await expect(joystickKnob).toBeVisible();
    const baseBox = await joystickBase.boundingBox();
    const restKnobBox = await joystickKnob.boundingBox();
    expect(baseBox).not.toBeNull();
    expect(restKnobBox).not.toBeNull();
    const baseCx = baseBox!.x + baseBox!.width / 2;
    const baseCy = baseBox!.y + baseBox!.height / 2;
    expect(Math.abs(restKnobBox!.x + restKnobBox!.width / 2 - baseCx)).toBeLessThanOrEqual(2.5);
    expect(Math.abs(restKnobBox!.y + restKnobBox!.height / 2 - baseCy)).toBeLessThanOrEqual(2.5);

    await joystickBase.dispatchEvent('pointerdown', { pointerId: 33, clientX: baseCx, clientY: baseCy, pointerType: 'touch' });
    await joystickBase.dispatchEvent('pointermove', { pointerId: 33, clientX: baseCx + 90, clientY: baseCy, pointerType: 'touch' });
    const draggedKnobBox = await joystickKnob.boundingBox();
    const dragOffset = Math.hypot(
      draggedKnobBox!.x + draggedKnobBox!.width / 2 - baseCx,
      draggedKnobBox!.y + draggedKnobBox!.height / 2 - baseCy
    );
    expect(dragOffset + draggedKnobBox!.width / 2).toBeLessThanOrEqual(baseBox!.width / 2 + 2.5);
    await joystickBase.dispatchEvent('pointerup', { pointerId: 33, clientX: baseCx + 90, clientY: baseCy, pointerType: 'touch' });

    // On-foot touch controls: VirtualJoystick + WALK/RUN toggle + JUMP button
    const walkRunBtn = page.getByRole('button', { name: /WALK|RUN/i });
    await expect(walkRunBtn).toBeVisible();
    await expect(walkRunBtn).toContainText('WALK');
    await walkRunBtn.click();
    await expect(walkRunBtn).toContainText('RUN');

    const jumpBtn = page.getByRole('button', { name: 'JUMP' });
    await expect(jumpBtn).toBeVisible();
    const jumpBox = await jumpBtn.boundingBox();
    expect(jumpBox).not.toBeNull();
    expect(jumpBox!.width).toBeGreaterThanOrEqual(40);
    expect(jumpBox!.height).toBeGreaterThanOrEqual(40);

    // Fast-travel bottom strip stays hidden on touch devices so it never overlaps pedals/joystick
    await expect(page.getByText('Scenic Highway')).toBeHidden();

    // Trigger JUMP pointer interaction
    await jumpBtn.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' });
    await jumpBtn.dispatchEvent('pointerup', { pointerId: 1, pointerType: 'touch' });

    // If near car, enter driving mode and verify GAS/Brake/Drift/Auto buttons
    const driveCarBtn = page.getByRole('button', { name: /Drive (Car|Apex|Volt|Titan|Interceptor|Crimson|Venom|Phantom)/i }).first();
    if (await driveCarBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await driveCarBtn.click();
      const gasBtn = page.getByRole('button', { name: /GAS/i });
      const brakeBtn = page.getByRole('button', { name: /Brake/i });
      const driftBtn = page.getByRole('button', { name: /Drift/i });
      const autoBtn = page.getByRole('button', { name: 'Auto' });

      await expect(gasBtn).toBeVisible();
      await expect(brakeBtn).toBeVisible();
      await expect(driftBtn).toBeVisible();
      await expect(autoBtn).toBeVisible();

      const gasBox = await gasBtn.boundingBox();
      const brakeBox = await brakeBtn.boundingBox();
      expect(gasBox!.width).toBeGreaterThanOrEqual(56);
      expect(gasBox!.height).toBeGreaterThanOrEqual(56);
      expect(brakeBox!.width).toBeGreaterThanOrEqual(48);
      expect(brakeBox!.height).toBeGreaterThanOrEqual(48);

      // Toggle Auto and press GAS
      await autoBtn.click();
      await expect(page.getByText('AUTODRIVE ACTIVE [C]')).toBeVisible();
      await gasBtn.dispatchEvent('pointerdown', { pointerId: 2, pointerType: 'touch' });
      await page.waitForTimeout(150);
      await gasBtn.dispatchEvent('pointerup', { pointerId: 2, pointerType: 'touch' });
    }

    expect(pageErrors).toEqual([]);
  });

  test('switches between mini-games (Tic-Tac-Toe 3D, Connect 4 3D, WWE Fighters) and back', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await dismissNameModalIfVisible(page);

    // Open Game Selector from Navbar
    await page.getByRole('button', { name: /3D City & Drive/i }).click();
    await expect(page.getByText('3D Tic-Tac-Toe').first()).toBeVisible();

    // Launch 3D Tic-Tac-Toe
    await page.getByText('3D Tic-Tac-Toe').first().click();
    await expect(page.getByRole('button', { name: /Exit to 3D City/i })).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();

    // Exit back to 3D City
    await page.getByRole('button', { name: /Exit to 3D City/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible();

    // Launch 3D Connect 4
    await page.getByRole('button', { name: /3D City & Drive/i }).click();
    await page.getByText('3D Connect 4').first().click();
    await expect(page.getByRole('button', { name: /Exit to 3D City/i })).toBeVisible();
    await expect(page.getByText('Casual')).toBeVisible();
    await expect(page.getByText('Tactical')).toBeVisible();
    await expect(page.getByText('Master')).toBeVisible();
    await page.getByRole('button', { name: /Exit to 3D City/i }).click();

    // Launch 3D WWE Fighters
    await page.getByRole('button', { name: /3D City & Drive/i }).click();
    await page.getByText('3D WWE Fighters').first().click();
    await expect(page.getByText('WWE ARENA')).toBeVisible();
    await page.getByRole('button', { name: /Exit to 3D City/i }).click();

    // Launch each newly completed arcade/sports game and verify clean mount & HUD
    for (const gameTitle of ['3D Tower Stacker', '3D Air Hockey', 'Darts 501', '3D Mini Golf', 'Ten-Pin Bowling', '3D Chess', '8-Ball Pool', 'Table Tennis']) {
      await page.getByRole('button', { name: /3D City & Drive/i }).click();
      await page.getByText(gameTitle).first().click();
      await expect(page.getByRole('button', { name: /Exit to 3D City/i })).toBeVisible();
      await expect(page.locator('canvas').first()).toBeVisible();
      await page.getByRole('button', { name: /Exit to 3D City/i }).click();
    }

    expect(pageErrors).toEqual([]);
  });

  test('API routes /api/leaderboard and /api/scores work correctly', async ({ request }) => {
    const getRes = await request.get('/api/leaderboard?gameId=tictactoe-3d');
    expect(getRes.status()).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.success).toBe(true);
    expect(Array.isArray(getJson.data)).toBe(true);

    const badPost = await request.post('/api/scores', {
      data: { gameId: 'tictactoe-3d' },
    });
    expect(badPost.status()).toBe(400);

    const spoofPost = await request.post('/api/scores', {
      data: { gameId: 'tictactoe-3d', playerName: 'PlaywrightTester', score: 999999 },
    });
    expect(spoofPost.status()).toBe(400);

    const goodPost = await request.post('/api/scores', {
      data: {
        gameId: 'tictactoe-3d',
        playerName: 'PlaywrightTester',
        score: 420,
      },
    });
    expect(goodPost.status()).toBe(200);
    const postJson = await goodPost.json();
    expect(postJson.success).toBe(true);

    const statsRes = await request.get('/api/stats?playerName=PlaywrightTester');
    expect(statsRes.status()).toBe(200);
    const statsJson = await statsRes.json();
    expect(statsJson.success).toBe(true);
    expect(statsJson.data.totals.wins).toBeGreaterThanOrEqual(1);
  });
});
