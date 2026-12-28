# Live class video, backgrounds and the whiteboard

How the live classroom sends video, why a picture can look blurry, how to change the limits, and what to do when a class reports a problem. What users see is in the spec, section 32. All of this runs in the browser (`cp`); the API only issues the room tokens.

## Where things are

| File | What it decides |
|---|---|
| `lib/live/quality.ts` | Sizes, frame rates and data limits for cameras and shared screens; what Automatic picks; how much of each person's video is asked for |
| `lib/live/fallback.ts` | When a poor connection drops to sound only, and when video comes back |
| `lib/live/stats.ts` | Turns WebRTC's statistics into the numbers under **Connection details** |
| `lib/live/use-livekit-room.ts` | The room: publishing, subscribing, screen sharing, messages |
| `lib/virtual-background.ts`, `lib/live/mask.ts`, `lib/live/background-processor.ts` | The camera background: the model, who counts as the main person, drawing, pace, clean-up |
| `lib/live/ink.ts`, `lib/live/stage-transport.ts`, `components/classroom/stage-sync.ts` | The whiteboard and the rest of the stage |

## Why the student looked blurry and the teacher didn't

The network and the LiveKit plan were not the cause. It follows from **how big each video is shown**:

- A camera is sent in up to three sizes. The room asks for the smallest one that fills the tile, and sizes nobody asks for are switched off at the sender.
- The teacher fills the student's screen, so the full picture is sent. The student was a 176 × 99 tile on the teacher's laptop, so 320 × 180 was all that was sent.
- Laptops set to 125% or 150% scaling were counted as ordinary screens, so a small picture was stretched over more real pixels. Small classes also got small gallery tiles.

Now a pinned student is sent in full, screen scaling is counted, and a small class fills the gallery. An unpinned strip tile is still sent small on purpose: it saves everyone's data.

## Changing the limits

- **Per person:** Video quality in the classroom toolbar. Kept on that device.
- **For everyone, Automatic's highest quality:** set these when building `cp`, then build again. Values: `saver`, `low`, `standard`, `hd`, `fullhd`.

  ```
  NEXT_PUBLIC_LIVE_TEACHER_QUALITY=hd
  NEXT_PUBLIC_LIVE_STUDENT_QUALITY=standard
  ```

  For a school on weak connections, `standard` for the teacher and `low` for students roughly halves the data.
- **The numbers themselves:** `CAMERA_PROFILES`, `SCREEN_PROFILES` and `LARGE_CLASS` in `lib/live/quality.ts`. They are upper limits; LiveKit still lowers them when the network can't cope.

| Profile | Picture | Limit | Smaller copies |
|---|---|---|---|
| `saver` | 320 × 180, 15 fps | 150 kbps | none |
| `low` | 640 × 360, 15 fps | 400 kbps | 180p |
| `standard` | 960 × 540, 20 fps | 600 kbps | 180p, 360p |
| `hd` | 1280 × 720, 25 fps | 1.2 Mbps | 180p, 360p |
| `fullhd` | 1920 × 1080, 30 fps | 2.5 Mbps | 180p, 540p |
| Shared screen | 1920 × 1080, 15 fps | 2 Mbps | 720p, 5 fps |

Speech is limited to 32 kbps for the teacher and 24 kbps for students, and has priority over video.

## When a class reports a problem

1. Ask the person to open **Video quality → Check my connection → Copy details for support**, and send you the text. It has no names, addresses or tokens. Get it from both sides if one sees a blurry picture of the other.
2. Read it:

| What you see | What it means | What to do |
|---|---|---|
| "held back by the connection" | Their upload is too slow | Data saver or Standard; move nearer the router; try mobile data |
| "held back by this device" | The processor is busy | Turn the background off, close other programs, choose Standard |
| Small picture received, nothing held back | The tile is small | Pin the person. This is not a fault |
| Lost on the way over 5%, delay over 300 ms | A poor network | Audio only until it improves |
| "blocks the fastest route (UDP)" | The school's or operator's network blocks UDP | See the next section |
| Background effect at 10 or 12 fps | A slow computer for this effect | Choose blur or None |

As a guide, loss under 1%, delay under 150 ms and jitter under 30 ms are good. Over 5%, 300 ms or 50 ms needs looking into.

For more detail, open `chrome://webrtc-internals` in another tab before joining, and save the dump after the problem shows. Treat that file as private: it has network addresses in it.

### Networks that block video

LiveKit Cloud provides its own relays, including over TLS on port 443, so most school firewalls work. If a network administrator asks what to allow, use LiveKit's current list at docs.livekit.io (firewall configuration). If you move to your own LiveKit server, UDP media ports, TCP fallback **and** TURN over TLS on 443 all have to be open, or classes on strict networks will fail.

### Checking on real phones and networks

None of this has been measured on real phones or on MTN, Telecel or AT. For each network, in the place and at the time of day classes are held:

1. Join as the teacher on a laptop and as a student on the phone. Turn Wi-Fi off on the phone.
2. Copy the connection details on both sides after one minute: strip tile, pinned, gallery, and with a shared screen.
3. Write one long line on the whiteboard and time how long the end of it takes to show.
4. Note the phone model, the signal bars, the network and the time. Repeat on an older, low-memory phone.

## Camera background

- The model runs on the graphics chip. It was also tried on the processor on an i7-8650U laptop and was slower in a real class (112 ms a frame against 74 ms at that point).
- The effect starts at 24 frames a second and slows in steps to 10 when a frame costs too much. It speeds up again when there is room.
- Only one main person is kept. Something touching or overlapping the teacher can still show; a plain wall, light in front and distance from what's behind are the real fix.
- If the effect can't start or stops, the camera goes off. It never falls back to showing the room.
- A phone held upright sends an upright picture. A preset can have a second, upright file (`UPRIGHT` in `lib/virtual-background.ts`); without one, only the middle third of the wide picture shows. Keep a logo in the top 15%, above the head: it is cropped from the bottom only. In a wide picture keep words within the outer quarter on each side: the head covers the middle.
- The size is read from the video itself, not the camera's settings, and again when the phone is turned.
- The model files come from Google's and jsDelivr's servers the first time. A network that blocks them can't use backgrounds.

## A loud, high noise in class

Two devices in one room: one's microphone hears the other's speaker, round and round. One live microphone is enough, since it hears itself from the other device. Echo cancelling only removes a device's own sound. Press **Someone near me** on one of them (sound and microphone off there), or use earphones on both.

## Whiteboard

While a stroke is being drawn, only its new points are sent (`ink` messages); the finished stroke is sent once more, whole. Before this, every update carried the whole stroke so far. A six-second line cost about 600 KB, and on a 700 kbps upload with 50 ms delay each way and 1% loss its end reached the student 3.4 to 4.7 seconds late. It now costs about 19 KB, and the end is 0.1 to 0.4 seconds late (one run before, two after, on one computer). Pictures and PDF pages on the board still have to arrive once before writing on them shows.

## Load test plan

**No capacity figure has been tested.** A bigger test can use up a plan's minutes and data, so agree the cost with the product owner first, and use a separate LiveKit project, never the one classes use.

Use LiveKit's own command line tool (`lk`). Check the options with `lk load-test --help`, as they change between versions:

```
lk load-test --url wss://TEST-PROJECT --api-key KEY --api-secret SECRET \
  --room load-100 --video-publishers 1 --audio-publishers 1 \
  --subscribers 100 --duration 5m
```

| Stage | Who | Go on only if |
|---|---|---|
| 1. Baseline | 1 teacher, 10 students, plus two real browsers | Loss under 1%, sound never breaks |
| 2. | 1 teacher, 100 students, 5 student cameras | The same, and joining takes under 5 seconds for 95 in 100 |
| 3. | 1 teacher, 200 students, 5 cameras, shared screen | The same |
| 4. | 1 teacher, 500 students, 2 cameras, shared screen | The same; the API answers token requests without errors when everyone joins within 2 minutes |

- Run the subscribers from more than one machine, or you measure your own machine.
- In every stage, keep two real browsers in the room: one writes on the board, the other notes the delay.
- Test joining separately: `lk` doesn't use our API. The scripts in `cpback/docs/load-tests` are the place to start.
- At each stage, note the plan's limits (people at once, minutes, data) and stop at the first one that is reached.
- Rough data at 500 students on Automatic: 500 × 1.3 Mbps is 650 Mbps leaving LiveKit, or about 290 GB an hour. Work out the price before stage 4.

## Server measurements

There are no server graphs for live video. `cpback/BACKEND_PLAN.md` plans Prometheus and Grafana for a later stage and nothing collects them yet, so nothing was added here. LiveKit Cloud's own dashboard shows sessions, loss and quality until then.

## Going back

Everything is in `cp`, with no database or API change, so reverting the commits and deploying is enough. A student whose page is still open from before an update keeps working: the board shows each stroke when it is finished. To lower quality without a revert, use the two build settings above.
