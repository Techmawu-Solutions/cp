"use client";

import { useState } from "react";
import { BackgroundPicker } from "@/components/classroom/background-picker";
import type { LiveKitRoom } from "@/lib/live/use-livekit-room";
import { useCurrentUser } from "@/lib/session";
import { NO_BACKGROUND, saveBackground, savedBackground, type BackgroundChoice } from "@/lib/virtual-background";

/**
 * The teacher's camera background in the room (spec section 32): the demo's
 * picker, put on the published camera as a LiveKit track processor, and
 * remembered in this browser for the next class.
 */
export function RoomBackground({ room, onClose }: { room: LiveKitRoom; onClose: () => void }) {
  const userId = useCurrentUser()?.user.id ?? "";
  const [choice, setChoice] = useState<BackgroundChoice>(() => (userId ? savedBackground(userId) : NO_BACKGROUND));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<MediaStream | null>(() => room.cameraPreview());
  const cameraOn = !!room.me?.camera;
  return (
    <BackgroundPicker
      open
      onOpenChange={(o) => !o && onClose()}
      value={choice}
      onChange={async (c) => {
        setChoice(c);
        if (userId) saveBackground(userId, c);
        setBusy(true);
        const failed = await room.setBackground(c);
        setError(failed);
        if (failed) setChoice(NO_BACKGROUND);
        setPreview(room.cameraPreview());
        setBusy(false);
      }}
      preview={preview}
      loading={busy}
      error={error}
      cameraOn={cameraOn}
    />
  );
}
