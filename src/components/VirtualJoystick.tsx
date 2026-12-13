'use client';

import React, { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onMove: (vector: { x: number; y: number }) => void;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onMove }) => {
  const [active, setActive] = useState(false);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);

  let maxRadius = 28; // recomputed from the real base size so the knob stays inside the ring

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic/expired pointer capture errors
    }
    setActive(true);
    updateKnob(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return;
    updateKnob(e.clientX, e.clientY);
  };

  const resetJoystick = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnobPos({ x: 0, y: 0 });
    onMove({ x: 0, y: 0 });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // Ignore synthetic/expired pointer capture errors
    }
    resetJoystick();
  };

  const handleLostCapture = () => {
    if (pointerIdRef.current !== null) {
      resetJoystick();
    }
  };

  const updateKnob = (clientX: number, clientY: number) => {
    if (!baseRef.current) return;
    const rect = baseRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // knob radius ~ 21% of base width: keep the whole knob inside the base circle
    maxRadius = Math.max(16, rect.width / 2 - rect.width * 0.21 - 2);
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist <= maxRadius) {
      setKnobPos({ x: dx, y: dy });
      onMove({ x: dx / maxRadius, y: dy / maxRadius });
    } else {
      const angle = Math.atan2(dy, dx);
      const nx = Math.cos(angle) * maxRadius;
      const ny = Math.sin(angle) * maxRadius;
      setKnobPos({ x: nx, y: ny });
      onMove({ x: nx / maxRadius, y: ny / maxRadius });
    }
  };

  return (
    <div
      ref={baseRef}
      data-testid="virtual-joystick"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handleLostCapture}
      className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/10 backdrop-blur-md border border-white/20 shadow-2xl flex items-center justify-center touch-none select-none active:bg-white/15 transition-colors pointer-events-auto"
    >
      {/* Centered inner guiding ring (absolute so it never shifts the thumb knob sideways in flex!) */}
      <div className="absolute inset-3 sm:inset-4 rounded-full border border-white/15 pointer-events-none" />

      {/* Dynamic Thumb Knob */}
      <div
        data-testid="virtual-joystick-knob"
        style={{
          transform: `translate3d(${knobPos.x}px, ${knobPos.y}px, 0)`,
        }}
        className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full shadow-lg will-change-transform pointer-events-none flex items-center justify-center ${
          active
            ? 'bg-gradient-to-tr from-cyan-400 to-emerald-400 scale-105 shadow-cyan-500/50'
            : 'bg-white/30 transition-transform duration-100'
        }`}
      >
        <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-white/80" />
      </div>
    </div>
  );
};
