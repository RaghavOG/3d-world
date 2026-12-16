'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { NetSession, NetState, NetTransport, normaliseRoomCode } from './netplay';
import { soundEngine } from './soundEngine';

interface UseOnlineRoomOptions {
  initialJoinCode?: string;
  onConnected?: (role: 'host' | 'guest') => void;
  onMessage?: (msg: Record<string, unknown>) => void;
  onClosed?: () => void;
}

export function useOnlineRoom({
  initialJoinCode,
  onConnected,
  onMessage,
  onClosed,
}: UseOnlineRoomOptions) {
  const sessionRef = useRef<NetSession | null>(null);
  const callbacksRef = useRef({ onConnected, onMessage, onClosed });
  callbacksRef.current = { onConnected, onMessage, onClosed };

  const [isRoomOpen, setIsRoomOpen] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [netState, setNetState] = useState<NetState>('idle');
  const [netTransport, setNetTransport] = useState<NetTransport>('webrtc');
  const [netMessage, setNetMessage] = useState('');
  const [role, setRole] = useState<'host' | 'guest' | null>(null);

  const leaveRoom = useCallback(() => {
    sessionRef.current?.dispose();
    sessionRef.current = null;
    setNetState('idle');
    setNetMessage('');
    setRoomCode('');
    setRole(null);
  }, []);

  const attach = useCallback((session: NetSession) => {
    sessionRef.current = session;
    setRoomCode(session.code);
    setRole(session.role);
    session.onMessage = (msg) => {
      callbacksRef.current.onMessage?.(msg);
    };
  }, []);

  const handleState = useCallback((state: NetState, message: string) => {
    setNetState(state);
    setNetMessage(message);
    if (sessionRef.current) {
      setNetTransport(sessionRef.current.transport);
    }
    if (state === 'connected' && sessionRef.current) {
      soundEngine.playWin();
      setIsRoomOpen(false);
      callbacksRef.current.onConnected?.(sessionRef.current.role);
    }
    if (state === 'closed') {
      callbacksRef.current.onClosed?.();
    }
  }, []);

  const hostRoom = useCallback(async () => {
    leaveRoom();
    setIsRoomOpen(true);
    try {
      const session = await NetSession.host(handleState);
      attach(session);
    } catch (err) {
      setNetState('error');
      setNetMessage(err instanceof Error ? err.message : 'Could not start room');
    }
  }, [leaveRoom, handleState, attach]);

  const joinRoom = useCallback(async (rawCode: string) => {
    const clean = normaliseRoomCode(rawCode);
    if (clean.length < 4) return;
    leaveRoom();
    setIsRoomOpen(true);
    try {
      const session = await NetSession.join(clean, handleState);
      attach(session);
    } catch (err) {
      setNetState('error');
      setNetMessage(err instanceof Error ? err.message : 'Could not join room');
    }
  }, [leaveRoom, handleState, attach]);

  const send = useCallback((msg: Record<string, unknown>) => {
    sessionRef.current?.send(msg);
  }, []);

  const autoJoinedRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (initialJoinCode && initialJoinCode !== autoJoinedRef.current) {
      autoJoinedRef.current = initialJoinCode;
      void joinRoom(initialJoinCode);
    }
  }, [initialJoinCode, joinRoom]);

  useEffect(() => {
    return () => {
      sessionRef.current?.dispose();
      sessionRef.current = null;
    };
  }, []);

  return {
    isRoomOpen,
    setIsRoomOpen,
    roomCode,
    netState,
    netTransport,
    netMessage,
    role,
    hostRoom,
    joinRoom,
    leaveRoom,
    send,
  };
}
