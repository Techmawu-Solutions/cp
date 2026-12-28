"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BarChart3, BookOpenText, Boxes, Clapperboard, Hand, LayoutGrid, Loader2, Maximize, MessageSquare, Mic, MicOff, MonitorUp, MoreVertical, PanelRightClose, PanelRightOpen, Paperclip, PictureInPicture2, Pin, PinOff, Presentation, Send, Settings2, SignalLow, Smile, UserX, Users, Video, VideoOff, Volume2, VolumeX, Wallpaper, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/common/user-avatar";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { refused } from "@/components/live/api-live";
import { BoardSaveContext, HostStageDialogs, useApiStage } from "@/components/live/api-stage";
import { FilesPanel, useLiveFiles } from "@/components/live/api-files";
import { RoomBackground } from "@/components/live/api-background";
import { VideoSettings } from "@/components/live/video-settings";
import { ClassChatLines } from "@/components/classroom/chat-lines";
import { Talking } from "@/components/classroom/talking";
import { mainOf } from "@/lib/live/main-view";
import { useLiveActions, useLobby, type LiveRow } from "@/lib/api/live";
import { galleryColumns, type VideoCap } from "@/lib/live/quality";
import { attachTrack, limitVideo, type LiveKitRoom, type Person } from "@/lib/live/use-livekit-room";
import { cn } from "@/lib/utils";

/**
 * The live classroom's video room on LiveKit (cp spec section 32): the stage
 * (Speaker or Gallery view, with pinning), everyone's tiles, the toolbar, and
 * the People and Chat panels. The host's waiting room, controls and ending
 * sit in the panel beside it (HostPanel in api-classroom).
 */

const REACTIONS = ["👍", "👏", "❤️", "😂", "😮", "🎉"];

/**
 * One video. Showing it is what asks for it: LiveKit sends the layer that fits this element's
 * size, up to `cap`, and stops sending when no element shows it. Never render it for a cap of "off".
 */
function TrackVideo({ person, screen, cap, className, videoRef }: { person: Person; screen?: boolean; cap: VideoCap; className?: string; videoRef?: React.RefObject<HTMLVideoElement | null> }) {
  const own = useRef<HTMLVideoElement>(null);
  const el = videoRef ?? own;
  const pub = screen ? person.screenPub : person.cameraPub;
  const track = pub?.track;
  useEffect(() => attachTrack(track, el.current), [track, el]);
  useEffect(() => limitVideo(pub, cap), [pub, track, cap]);
  return <video ref={el} autoPlay playsInline muted className={cn("size-full bg-black", screen ? "object-contain" : "object-cover", !screen && person.isLocal && "-scale-x-100", className)} />;
}

/** Plays everyone else's sound: their microphones and shared screens' audio (in a breakout group, only the group's). */
export function RoomAudio({ room, only }: { room: LiveKitRoom; only?: Set<string> | null }) {
  return (
    <>
      {room.tracks.audio
        .filter((t) => !only || only.has(t.identity))
        .map((t) => (
          <AudioTrack key={t.sid} track={t.track} />
        ))}
    </>
  );
}

function AudioTrack({ track }: { track: Parameters<typeof attachTrack>[0] }) {
  const el = useRef<HTMLAudioElement>(null);
  useEffect(() => attachTrack(track, el.current), [track]);
  return <audio ref={el} autoPlay />;
}

function Tile({ p, cap, large, pinned, onPin, actions }: { p: Person; cap: VideoCap; large?: boolean; pinned?: boolean; onPin?: () => void; actions?: React.ReactNode }) {
  const talking = p.speaking && p.mic;
  return (
    <div className={cn("group relative overflow-hidden rounded-xl bg-slate-800 ring-1 ring-white/10", talking && "ring-2 ring-emerald-400", large ? "size-full" : "aspect-video")}>
      {p.camera && cap !== "off" ? (
        <TrackVideo person={p} cap={cap} />
      ) : (
        <div className="flex size-full items-center justify-center">
          <UserAvatar name={p.name} size={large ? "xl" : "lg"} />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/50 px-2 py-1 text-xs">
        {talking ? <Talking /> : p.mic ? <Mic className="size-3.5 text-emerald-300" /> : <MicOff className="size-3.5 text-red-300" />}
        <span className="min-w-0 flex-1 truncate" data-no-translate>
          {p.name}
        </span>
        {p.isLocal && <span className="text-slate-300">(you)</span>}
        {p.role === "host" && <span className="rounded bg-white/15 px-1 text-[10px]">Teacher</span>}
        {(p.link === "poor" || p.link === "lost") && (
          <span role="img" aria-label="Weak connection" title="Weak connection">
            <SignalLow className="size-3.5 text-amber-300" />
          </span>
        )}
      </div>
      {p.hand && (
        <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-medium text-slate-900">
          <Hand className="size-3.5" /> Hand raised
        </span>
      )}
      <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
        {onPin && (
          <button onClick={onPin} className="rounded-md bg-black/60 p-1" aria-label={pinned ? "Unpin" : "Pin"}>
            {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
          </button>
        )}
        {actions}
      </div>
    </div>
  );
}

export function VideoRoom({ live, room, side }: { live: LiveRow; room: LiveKitRoom; side?: React.ReactNode }) {
  const actions = useLiveActions();
  const host = live.my_role === "host";
  const [view, setView] = useState<"speaker" | "gallery">("speaker");
  const [pinned, setPinned] = useState<string | null>(null);
  const [panel, setPanel] = useState<"people" | "chat" | "host" | "polls" | "breakout" | "files" | null>(host ? "host" : null);
  // The main stage (spec section 32): the whiteboard, presenting, a video for everyone, polls, breakout rooms.
  const s = useApiStage(live, room);
  const [presentOpen, setPresentOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const content = s.board ?? s.shared;
  const [removing, setRemoving] = useState<Person | null>(null);
  const [seenChat, setSeenChat] = useState(0);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  // Files the teacher shares with the class (spec section 32).
  const files = useLiveFiles(live, room);
  const [seenFiles, setSeenFiles] = useState(0);
  const newFiles = panel === "files" ? 0 : Math.max(0, files.files.length - seenFiles);
  // Counted here too, so the teacher sees who is waiting while the panel is hidden.
  const waiting = useLobby(live.id, host).waiting.length;
  const stage = useRef<HTMLDivElement>(null);
  const mainVideo = useRef<HTMLVideoElement>(null);
  const visible = room.people.filter((p) => p.role !== "observer" && (!s.only || s.only.has(p.identity)));
  const main = mainOf(visible, pinned);
  const mainCap = main ? room.capFor(main.person, main.screen, true) : "off";
  const unread = panel === "chat" ? 0 : Math.max(0, room.chat.length - seenChat);
  const raised = visible.filter((p) => p.hand).length;
  const me = room.me;

  useEffect(() => {
    if (room.error) {
      toast.error(room.error);
      room.clearError();
    }
    if (room.notice) {
      toast.info(room.notice);
      room.clearNotice();
    }
  }, [room]);

  const openPanel = (p: typeof panel) => {
    if (p === "chat") setSeenChat(room.chat.length);
    if (p === "files") setSeenFiles(files.files.length);
    setPanel((cur) => (cur === p ? null : p));
  };

  const hostMenu = (p: Person) =>
    host && !p.isLocal ? (
      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-md bg-black/60 p-1" aria-label="More">
          <MoreVertical className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {p.mic && (
            <DropdownMenuItem onClick={() => actions.mute(live.id, p.identity).then(() => toast.success("Muted"), (e) => refused(e, "They couldn't be muted."))}>
              <MicOff /> Mute
            </DropdownMenuItem>
          )}
          {p.hand && (
            <DropdownMenuItem onClick={() => void room.lowerHand(p.identity)}>
              <Hand /> Lower hand
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="text-red-400" onClick={() => setRemoving(p)}>
            <UserX /> Remove from class
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null;

  const pip = async () => {
    const v = mainVideo.current;
    if (!v || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await v.requestPictureInPicture().catch(() => toast.error("Picture-in-picture isn't available for this video."));
  };
  const fullscreen = () => (document.fullscreenElement ? void document.exitFullscreen() : void stage.current?.requestFullscreen().catch(() => undefined));

  return (
    <BoardSaveContext.Provider value={s.boardSave}>
    <div className="flex min-h-0 flex-1 flex-col">
      {!room.nearby && <RoomAudio room={room} only={s.only} />}
      {/* One row, never taller than the space there is: a long panel scrolls instead of covering the toolbar. */}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 p-3 lg:grid-cols-[1fr_auto]">
        <div ref={stage} className="relative flex min-h-0 flex-col gap-3 bg-slate-950">
          {room.nearby && (
            <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-amber-500/15 px-3 py-2 text-sm text-amber-200">
              <span>The class sound and your microphone are off on this device, to stop the loud noise between two devices. Keep them on for one device only: it hears and speaks for both.</span>
              <button onClick={() => void room.setNearby(false)} className="font-medium underline">
                Turn sound back on
              </button>
            </div>
          )}
          {room.audioBlocked && !room.nearby && (
            <button onClick={() => void room.startAudio()} className="flex items-center justify-center gap-2 rounded-lg bg-amber-500/20 px-3 py-2 text-sm text-amber-100">
              <Volume2 className="size-4" /> Click to turn on the class&apos;s sound
            </button>
          )}
          {room.state === "reconnecting" && <p className="rounded-lg bg-amber-500/15 px-3 py-2 text-center text-sm text-amber-200">Your connection dropped. Reconnecting…</p>}
          {room.audioOnly && (
            <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-amber-500/15 px-3 py-2 text-sm text-amber-200">
              <span>Your connection is slow, so video is paused to keep the sound clear. It comes back by itself when the connection improves.</span>
              <button onClick={room.showVideoAgain} className="font-medium underline">
                Show video now
              </button>
            </div>
          )}
          {s.banner}
          {s.takeover ? (
            <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl bg-slate-900">{s.takeover}</div>
          ) : content ? (
            <>
              <div className="relative min-h-64 flex-1 overflow-hidden rounded-2xl bg-black">{content}</div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {visible.map((p) => (
                  <div key={p.identity} className="w-36 shrink-0">
                    <Tile p={p} cap={room.capFor(p, false, false)} actions={hostMenu(p)} />
                  </div>
                ))}
              </div>
            </>
          ) : view === "speaker" && main ? (
            <>
              <div className={cn("relative min-h-64 flex-1 overflow-hidden rounded-2xl bg-black", !main.screen && main.person.speaking && main.person.mic && "ring-2 ring-emerald-400")}>
                {(main.screen || main.person.camera) && mainCap !== "off" ? (
                  <TrackVideo person={main.person} screen={main.screen} cap={mainCap} videoRef={mainVideo} className="object-contain" />
                ) : main.screen ? (
                  <p className="flex size-full items-center justify-center p-6 text-center text-sm text-slate-300">A screen is being shared, but you chose to receive audio only. Change it under Video quality to see it.</p>
                ) : (
                  <div className="flex size-full items-center justify-center">
                    <UserAvatar name={main.person.name} size="xl" />
                  </div>
                )}
                <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-black/60 px-2 py-0.5 text-xs">
                  {main.person.speaking && main.person.mic && <Talking />}
                  <span data-no-translate>
                    {main.person.name}
                    {main.screen ? " · screen" : ""}
                  </span>
                </span>
                {pinned === main.person.identity && (
                  <Button variant="secondary" size="sm" className="absolute top-2 right-2" onClick={() => setPinned(null)}>
                    <PinOff /> Unpin
                  </Button>
                )}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {visible
                  .filter((p) => !(p.identity === main.person.identity && !main.screen))
                  .map((p) => (
                    <div key={p.identity} className="w-44 shrink-0">
                      <Tile p={p} cap={room.capFor(p, false, false)} pinned={pinned === p.identity} onPin={() => setPinned(pinned === p.identity ? null : p.identity)} actions={hostMenu(p)} />
                    </div>
                  ))}
              </div>
            </>
          ) : (
            <div className={cn("grid flex-1 auto-rows-min gap-3 overflow-y-auto", galleryColumns(visible.length))}>
              {visible.some((p) => p.screen) && (
                <button onClick={() => (setView("speaker"), setPinned(null))} className="col-span-full rounded-lg bg-blue-500/15 px-3 py-2 text-sm text-blue-200">
                  Something is being shared — show it
                </button>
              )}
              {visible.map((p) => (
                <Tile key={p.identity} p={p} cap={room.capFor(p, false, false)} pinned={pinned === p.identity} onPin={() => (setPinned(p.identity), setView("speaker"))} actions={hostMenu(p)} />
              ))}
            </div>
          )}
          {room.reactions.length > 0 && (
            <div className="pointer-events-none absolute right-3 bottom-3 flex gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-sm">
              {Object.entries(room.reactions.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.emoji]: (acc[r.emoji] ?? 0) + 1 }), {})).map(([emoji, n]) => (
                <span key={emoji}>
                  {emoji} {n > 1 && <span className="text-xs">{n}</span>}
                </span>
              ))}
            </div>
          )}
        </div>
        {panel && (
          <aside className="fixed inset-0 z-40 flex flex-col bg-slate-950 p-3 lg:static lg:z-auto lg:min-h-0 lg:w-80 lg:p-0">
            <Button variant="outline" size="sm" className="mb-2 self-start lg:hidden" onClick={() => setPanel(null)}>
              Back to class
            </Button>
            <Button variant="ghost" size="sm" className="mb-2 hidden self-end text-slate-300 lg:inline-flex" onClick={() => setPanel(null)}>
              <PanelRightClose /> Hide panel
            </Button>
            {panel === "host" && side}
            {panel === "people" && <PeoplePanel room={room} visible={visible} hostMenu={hostMenu} host={host} raised={raised} />}
            {panel === "chat" && <ChatPanel room={room} host={host} />}
            {panel === "files" && <FilesPanel files={files} host={host} />}
            {panel === "polls" && <section className="dark flex min-h-0 flex-1 flex-col rounded-2xl bg-slate-900 ring-1 ring-white/10">{s.pollPanel}</section>}
            {panel === "breakout" && host && <section className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-2xl bg-white text-slate-900 ring-1 ring-white/10">{s.breakoutSetup(() => setPanel(null))}</section>}
          </aside>
        )}
        {!panel && host && (
          <Button variant="outline" size="icon" className="relative hidden lg:inline-flex" onClick={() => setPanel("host")} aria-label="Show class controls" title="Show class controls">
            <PanelRightOpen />
            {waiting > 0 && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-amber-400 px-1.5 text-[10px] text-slate-900">{waiting}</span>}
          </Button>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-2 border-t border-white/10 px-3 py-2">
        <Button variant={room.nearby ? "secondary" : "outline"} size="sm" onClick={() => void room.setNearby(!room.nearby)} aria-pressed={room.nearby} aria-label="Someone near me is in this class" title="Someone near me is in this class: turns off the sound and microphone here">
          <VolumeX /> <span className="hidden sm:inline">Someone near me</span>
        </Button>
        {me?.role !== "observer" && (
          <>
            <Button variant={me?.mic ? "secondary" : "destructive"} size="sm" onClick={() => void room.toggleMic()} disabled={!room.can.mic && !me?.mic} aria-label={me?.mic ? "Mute microphone" : "Unmute microphone"}>
              {me?.mic ? <Mic /> : <MicOff />}
              <span className="hidden sm:inline">{me?.mic ? "Mute" : room.can.mic ? "Unmute" : "Muted by teacher"}</span>
            </Button>
            <Button variant={me?.camera ? "secondary" : "outline"} size="sm" onClick={() => void room.toggleCamera()} disabled={room.cameraStarting || (!room.can.camera && !me?.camera)} aria-label={me?.camera ? "Turn camera off" : "Turn camera on"}>
              {room.cameraStarting ? <Loader2 className="animate-spin" /> : me?.camera ? <Video /> : <VideoOff />}
              <span className="hidden sm:inline">{me?.camera ? "Stop video" : "Start video"}</span>
            </Button>
            {host && (
              <Button variant="outline" size="sm" onClick={() => setBackgroundOpen(true)} aria-label="Camera background" title="Camera background">
                <Wallpaper />
              </Button>
            )}
            {room.can.screen && (
              <Button variant={me?.screen ? "secondary" : "outline"} size="sm" onClick={() => void room.toggleScreen()}>
                <MonitorUp /> <span className="hidden sm:inline">{me?.screen ? "Stop sharing" : "Share screen"}</span>
              </Button>
            )}
            {!host && (
              <Button variant={me?.hand ? "secondary" : "outline"} size="sm" onClick={() => void room.setHand(!me?.hand)}>
                <Hand /> <span className="hidden sm:inline">{me?.hand ? "Lower hand" : "Raise hand"}</span>
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" aria-label="React" />}>
                <Smile />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="flex gap-1 p-1">
                {REACTIONS.map((e) => (
                  <DropdownMenuItem key={e} className="text-lg" onClick={() => void room.react(e)}>
                    {e}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
        {host && (
          <>
            <Button variant={s.whiteboard ? "secondary" : "outline"} size="sm" onClick={s.toggleBoard}>
              <Presentation /> <span className="hidden sm:inline">{s.whiteboard ? "Hide board" : "Whiteboard"}</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPresentOpen(true)}>
              <BookOpenText /> <span className="hidden sm:inline">Present</span>
            </Button>
            <Button variant={s.media ? "secondary" : "outline"} size="sm" onClick={() => (s.media ? s.stopVideo() : setVideoOpen(true))}>
              <Clapperboard /> <span className="hidden sm:inline">{s.media ? "Stop video" : "Play video"}</span>
            </Button>
            <Button variant={s.breakoutOpen || panel === "breakout" ? "secondary" : "outline"} size="sm" onClick={() => (s.breakoutOpen ? (s.leaveRoomView(), setPanel(null)) : openPanel("breakout"))}>
              <Boxes /> <span className="hidden sm:inline">{s.breakoutOpen ? "All rooms" : "Breakouts"}</span>
            </Button>
          </>
        )}
        <Button variant={panel === "polls" ? "secondary" : "outline"} size="sm" onClick={() => openPanel("polls")}>
          <BarChart3 /> <span className="hidden sm:inline">Polls</span>
          {s.openPoll && <span className="size-2 rounded-full bg-blue-400" />}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setView(view === "speaker" ? "gallery" : "speaker")}>
          <LayoutGrid /> <span className="hidden sm:inline">{view === "speaker" ? "Gallery" : "Speaker"}</span>
        </Button>
        <Button variant={room.quality.incoming === "audio" ? "secondary" : "outline"} size="sm" onClick={() => setQualityOpen(true)} aria-label="Video quality" title="Video quality">
          <Settings2 />
          {(room.myLink === "poor" || room.myLink === "lost") && (
            <span role="img" aria-label="Your connection is weak" title="Your connection is weak">
              <SignalLow className="text-amber-300" />
            </span>
          )}
        </Button>
        <Button variant="outline" size="sm" onClick={() => void pip()} aria-label="Picture-in-picture">
          <PictureInPicture2 />
        </Button>
        <Button variant="outline" size="sm" onClick={fullscreen} aria-label="Fullscreen">
          <Maximize />
        </Button>
        <Button variant={panel === "people" ? "secondary" : "outline"} size="sm" onClick={() => openPanel("people")}>
          <Users /> <span className="hidden sm:inline">People</span> {visible.length}
          {raised > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] text-slate-900">{raised}</span>}
        </Button>
        <Button variant={panel === "chat" ? "secondary" : "outline"} size="sm" onClick={() => openPanel("chat")}>
          <MessageSquare /> <span className="hidden sm:inline">Chat</span>
          {unread > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[10px] text-white">{unread}</span>}
        </Button>
        <Button variant={panel === "files" ? "secondary" : "outline"} size="sm" onClick={() => openPanel("files")}>
          <Paperclip /> <span className="hidden sm:inline">Files</span>
          {newFiles > 0 && <span className="rounded-full bg-blue-500 px-1.5 text-[10px] text-white">{newFiles}</span>}
        </Button>
        {host && (
          <Button variant={panel === "host" ? "secondary" : "outline"} size="sm" onClick={() => openPanel("host")}>
            Class
            {waiting > 0 && panel !== "host" && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] text-slate-900">{waiting}</span>}
          </Button>
        )}
      </footer>
      {!host && s.openPoll && panel !== "polls" && (
        <button onClick={() => openPanel("polls")} className="fixed bottom-20 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-medium shadow-lg">
          <BarChart3 className="size-4 shrink-0" /> <span className="truncate">New poll: <span data-no-translate>{s.openPoll.question.slice(0, 40)}</span></span>
        </button>
      )}
      {qualityOpen && <VideoSettings room={room} host={host} onClose={() => setQualityOpen(false)} />}
      {host && backgroundOpen && <RoomBackground room={room} onClose={() => setBackgroundOpen(false)} />}
      {host && <HostStageDialogs live={live} s={s} presentOpen={presentOpen} setPresentOpen={setPresentOpen} videoOpen={videoOpen} setVideoOpen={setVideoOpen} onShareScreen={room.can.screen ? () => void room.toggleScreen() : undefined} />}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove from the class?"
        description="They leave the class now and can't come back until you let them back in."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          try {
            await actions.remove(live.id, removing.identity);
            toast.success("Removed from the class");
          } catch (e) {
            refused(e, "They couldn't be removed.");
          }
          setRemoving(null);
        }}
      />
    </div>
    </BoardSaveContext.Provider>
  );
}

function PeoplePanel({ room, visible, hostMenu, host, raised }: { room: LiveKitRoom; visible: Person[]; hostMenu: (p: Person) => React.ReactNode; host: boolean; raised: number }) {
  const ordered = [...visible].sort((a, b) => Number(b.role === "host") - Number(a.role === "host") || Number(b.hand) - Number(a.hand) || a.name.localeCompare(b.name));
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-2xl bg-slate-900 p-3 ring-1 ring-white/10">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{`In the class (${visible.length})`}</h2>
        {host && raised > 0 && (
          <Button size="sm" variant="ghost" onClick={() => void room.lowerHand()}>
            Lower all hands
          </Button>
        )}
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {ordered.map((p) => (
          <li key={p.identity} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm hover:bg-white/5">
            <UserAvatar name={p.name} size="sm" />
            <span className="min-w-0 flex-1 truncate" data-no-translate>
              {p.name}
            </span>
            {p.isLocal && <span className="text-xs text-slate-400">(you)</span>}
            {p.role === "host" && <span className="text-xs text-slate-400">Teacher</span>}
            {p.hand && <Hand className="size-4 text-amber-300" />}
            {p.speaking && p.mic ? <Talking /> : p.mic ? <Mic className="size-4 text-slate-300" /> : <MicOff className="size-4 text-slate-500" />}
            {p.camera ? <Video className="size-4 text-slate-300" /> : <VideoOff className="size-4 text-slate-500" />}
            {hostMenu(p)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ChatPanel({ room, host }: { room: LiveKitRoom; host: boolean }) {
  const [text, setText] = useState("");
  const [announce, setAnnounce] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [room.chat.length]);
  const send = () => {
    if (!text.trim()) return;
    void room.sendChat(text, announce);
    setText("");
  };
  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-2xl bg-slate-900 ring-1 ring-white/10">
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {room.chat.length === 0 && <p className="text-center text-xs text-slate-400">Messages here are seen by everyone in the class, and aren&apos;t kept after it ends.</p>}
        <ClassChatLines lines={room.chat} meId={room.me?.identity ?? ""} />
        <div ref={bottom} />
      </div>
      <div className="space-y-2 border-t border-white/10 p-2">
        {host && (
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} /> Send as an announcement
          </label>
        )}
        <div className="flex gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send())} placeholder="Message the class" maxLength={2000} />
          <Button size="icon" onClick={send} aria-label="Send">
            <Send />
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Shown once the room has let the person go. */
export function RoomGone({ why, onClose }: { why: "removed" | "elsewhere" | "lost"; onClose: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-center">
      <X className="size-10 text-slate-400" />
      <h2 className="text-lg font-semibold">{why === "removed" ? "You were removed from this class" : why === "elsewhere" ? "You joined this class somewhere else" : "You lost the connection to the class"}</h2>
      <p className="max-w-md text-sm text-slate-400">
        {why === "removed" ? "You can join again when the teacher lets you back in." : why === "elsewhere" ? "This session closed because you joined the class on another device or browser." : "Check your internet connection, then join again."}
      </p>
      {why !== "removed" && <Button onClick={onClose}>Join again</Button>}
    </div>
  );
}
