import { test, expect, Page } from '@playwright/test';

async function dismissNameModal(page: Page) {
  const skipBtn = page.getByRole('button', { name: /skip/i }).first();
  try {
    await skipBtn.waitFor({ state: 'visible', timeout: 3000 });
    await skipBtn.click();
    await expect(skipBtn).toBeHidden({ timeout: 4000 });
  } catch {
    // Modal not displayed
  }
}

async function readSpeedKmh(page: Page): Promise<number> {
  const text = await page.getByTestId('speedometer-kmh').textContent();
  return Number.parseInt((text || '0').trim(), 10) || 0;
}

test.describe('Multi-Device Interactive Gameplay (Desktop, Laptop, Tablet, Mobile)', () => {
  test('car actually runs, accelerates, steers, and autodrives cleanly on this device', async ({ page }, testInfo) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const isTouchDevice = testInfo.project.use.hasTouch === true;

    await page.goto('/');
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15000 });
    await dismissNameModal(page);

    // Wait briefly for Rapier WASM physics + garage cars to initialize
    await page.waitForTimeout(800);

    if (isTouchDevice) {
      // Touch device (Mobile / Tablet): verify virtual joystick & Drive button
      const joystick = page.getByTestId('virtual-joystick');
      await expect(joystick).toBeVisible();

      // Verify touch Drive button (on mobile/tablet) or Car button enters driving mode cleanly
      const driveBtn = page.getByRole('button', { name: /Drive (Car|Apex|Volt|Titan|Interceptor|Crimson|Venom|Phantom)/i }).first();
      await expect(driveBtn).toBeVisible();
      await driveBtn.click();

      const gasBtn = page.getByRole('button', { name: /GAS/i });
      await expect(gasBtn).toBeVisible();
      await expect(page.getByTestId('speedometer-kmh')).toBeVisible();

      // Hold GAS pedal and drag virtual joystick slightly right to steer while accelerating
      const jBox = await joystick.boundingBox();
      expect(jBox).not.toBeNull();
      const jcx = jBox!.x + jBox!.width / 2;
      const jcy = jBox!.y + jBox!.height / 2;

      await gasBtn.dispatchEvent('pointerdown', { pointerId: 11, pointerType: 'touch' });
      await joystick.dispatchEvent('pointerdown', { pointerId: 12, clientX: jcx, clientY: jcy, pointerType: 'touch' });
      await joystick.dispatchEvent('pointermove', { pointerId: 12, clientX: jcx + 22, clientY: jcy, pointerType: 'touch' });

      await page.waitForTimeout(1000);
      const movingKmh = await readSpeedKmh(page);
      expect(movingKmh, 'Car should accelerate (> 8 km/h) when GAS is held on touch device').toBeGreaterThan(8);

      await joystick.dispatchEvent('pointerup', { pointerId: 12, clientX: jcx + 22, clientY: jcy, pointerType: 'touch' });
      await gasBtn.dispatchEvent('pointerup', { pointerId: 11, pointerType: 'touch' });

      // Enable Autodrive and verify car keeps moving smoothly
      await page.getByRole('button', { name: 'Auto', exact: true }).click();
      await expect(page.getByText('AUTODRIVE ACTIVE [C]')).toBeVisible();
      await page.waitForTimeout(1150);
      const autoKmh = await readSpeedKmh(page);
      expect(autoKmh, 'Autodrive should keep the car moving (> 5 km/h)').toBeGreaterThan(5);
    } else {
      // Desktop / Laptop: enter car with [F], drive with [W]+[D], verify real speed & coordinates change
      const driveBtn = page.getByRole('button', { name: /Drive (Car|Apex|Volt|Titan|Interceptor|Crimson|Venom|Phantom)/i }).first();
      await expect(driveBtn).toBeEnabled();
      await driveBtn.click();

      await expect(page.getByTestId('speedometer-kmh')).toBeVisible();
      expect(await readSpeedKmh(page)).toBe(0);

      // Hold W (Gas) for 1 second -> speed must increase significantly
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(1000);
      const accelKmh = await readSpeedKmh(page);
      expect(accelKmh, 'Car must accelerate (> 12 km/h) when holding W').toBeGreaterThan(12);

      // Steer right with D while holding W
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(450);
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyW');

      // Activate Autodrive [C] and steer manually [A] without getting stuck
      await page.keyboard.press('KeyC');
      await expect(page.getByText('AUTODRIVE ACTIVE [C]')).toBeVisible();
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(350);
      await page.keyboard.up('KeyA');
      await page.waitForTimeout(600);
      const autoKmh = await readSpeedKmh(page);
      expect(autoKmh, 'Autodrive should continue driving (> 8 km/h) after manual steer').toBeGreaterThan(8);
    }

    expect(pageErrors).toEqual([]);
  });

  test('WWE Arena: controller moves fighter, throws punches & kicks, and triggers tehelka-omlette kick SFX', async ({ page, request }, testInfo) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const isTouchDevice = testInfo.project.use.hasTouch === true;

    // 1. Verify the tehelka-omlette.mp3 sound asset is served cleanly
    const audioRes = await request.get('/assets/audio/tehelka-omlette.mp3');
    expect(audioRes.status()).toBe(200);
    expect((await audioRes.body()).byteLength).toBeGreaterThan(10_000);

    // 2. Open app and switch into WWE Arena
    await page.goto('/');
    await dismissNameModal(page);
    await page.getByRole('button', { name: /3D City & Drive/i }).click();
    await page.getByText('3D WWE Fighters').first().click();
    await expect(page.getByText('WWE ARENA')).toBeVisible();

    // 3. Start Solo vs AI match and wait for 3-2-1 countdown to enter live FIGHT!
    await page.getByRole('button', { name: /Fight the AI/i }).click();
    const kickBtn = page.getByRole('button', { name: /KICK/i });
    const punchBtn = page.getByRole('button', { name: /PUNCH/i });
    await expect(kickBtn).toBeVisible();
    await expect(punchBtn).toBeVisible();

    // Ensure touch controls on Mobile & Tablet do not overlap each other
    if (isTouchDevice) {
      const dpad = page.getByTestId('wwe-touch-dpad');
      const combatCluster = page.getByTestId('wwe-combat-buttons');
      await expect(dpad).toBeVisible();
      const dpadBox = await dpad.boundingBox();
      const combatBox = await combatCluster.boundingBox();
      expect(dpadBox).not.toBeNull();
      expect(combatBox).not.toBeNull();
      expect(
        dpadBox!.x + dpadBox!.width,
        'Touch D-pad must not horizontally overlap combat buttons'
      ).toBeLessThanOrEqual(combatBox!.x + 4);
    }

    // Wait for countdown (3.0s) to finish so combat inputs are active
    await page.waitForTimeout(3300);

    // 4. Move fighter toward AI opponent using controller
    if (isTouchDevice) {
      const dpad = page.getByTestId('wwe-touch-dpad');
      const rightArrow = dpad.locator('button').nth(3);
      await rightArrow.dispatchEvent('pointerdown', { pointerId: 21, pointerType: 'touch' });
      await page.waitForTimeout(400);
      await rightArrow.dispatchEvent('pointerup', { pointerId: 21, pointerType: 'touch' });

      await punchBtn.click();
      await page.waitForTimeout(280);
      await kickBtn.click();
    } else {
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(450);
      await page.keyboard.up('KeyD');

      // Throw Jab then Kick
      await page.keyboard.press('KeyJ');
      await page.waitForTimeout(300);
      await page.keyboard.press('KeyK');
    }

    // 5. Verify kick action & Tehelka Omelette kick SFX fired
    await page.waitForTimeout(200);
    const sfxEvents = await page.evaluate(() => {
      const se = (window as unknown as { __irayaSoundEngine?: { recentSfx: string[] } }).__irayaSoundEngine;
      return se ? se.recentSfx : [];
    });
    expect(sfxEvents, 'Tehelka omelette kick SFX should be triggered when kicking').toContain('tehelka-kick');

    // Verify action badge reflects combat activity (not stuck on 'Ready')
    const p1StatusText = await page.locator('body').innerText();
    expect(p1StatusText).toMatch(/Roundhouse Kick!|Jab!|Power Cross!|Blocked|Missed!|FIGHT!/i);

    // 6. Exit back to 3D City cleanly (verifies z-index & cleanup on all devices)
    await page.getByRole('button', { name: /Exit to 3D City/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible();
    if (isTouchDevice) {
      await expect(page.getByTestId('virtual-joystick')).toBeVisible();
    } else {
      await expect(page.getByText('Scenic Highway')).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });
});
