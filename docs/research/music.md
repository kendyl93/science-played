# Music research for "Science, Played"

Researched 2026-12-22. Nothing was downloaded, committed or published.

**Read this first.** I read every license on the live page (or the artist's own license page). I did **not listen** to any track. Mood notes come from the artist's own description and tags. Listen to the top five before you commit to one.

## Recommendation for "Into the atom"

**Pick:** Scott Buckley, *Penumbra* (CC-BY 4.0). Strings, atmospheric synth and field recordings, "a tender, glacial meditation". Human-made, slow, no beat. It fits the amber haze.
**Second pick:** Scott Buckley, *Unraveling* (CC-BY 4.0). "Ambient, introspective strings and synth", with "a smidge of hope". Use it as the alternate or for the finale.

**Setup: one long track, looped, with a slow fade.** No layers for the first version.
- Both tracks are about 7.5 minutes. That is long enough that a loop is rarely noticed.
- Restart the track with a 4 to 6 second crossfade (two audio elements, or one Web Audio source with a gain ramp). Do not rely on `loop = true` with MP3 or AAC; both add a small gap.
- Start playback on the first tap (the "begin" button or first touch). iOS will not play audio before a user gesture. Create or resume the `AudioContext` inside that tap handler.
- Add a mute toggle that is easy to find, and remember the choice in `localStorage`.

**If you later want layers (void, orbital, nucleus):** use the *Orbit* pack by Florian Stracker. It is the only free pack I found that ships real stems, no credit needed. See the layers section below.

**File format and size**
- Ship **AAC in .m4a at about 128 kbps** as the main file. It plays on every iPhone and every desktop browser. A 7.5 minute track is about 7 MB.
- Optionally add an **OGG Vorbis** source for Chrome and Firefox. Do not make OGG the only format. I did not verify Safari's Ogg support, so treat it as unsupported on iPhone.
- Do not ship the originals. The Buckley MP3s are 18 MB each (about 320 kbps); re-encode them. Re-encoding a CC-BY track for web delivery is fine.
- Stream the file with a normal `<audio>` element or `fetch` and decode lazily. Do not put a 7 MB file in the first page load.
- On iPhone the ringer (silent) switch can mute Web Audio, while a plain `<audio>` element still plays. This is a known quirk that I did not re-test. Say "turn the ringer on" in a small hint if a tester reports silence.

**Credits screen (required for CC-BY).** Add a "Music" line to the credits or about screen:

> "Penumbra" by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au

Put the same text in the repo (for example `CREDITS.md`) next to the audio files.

## Ranked candidates

Lengths marked `~` are my estimate from the MP3 file size, assuming 320 kbps. All others are as stated on the page. "Loops" says whether the artist made it loop-safe. Plain tracks need your own crossfade.

| # | Title | Artist | URL | License (key term) | Length | Loops? | Mood | Fits |
|---|---|---|---|---|---|---|---|---|
| 1 | Penumbra | Scott Buckley | https://www.scottbuckley.com.au/library/penumbra/ | CC BY 4.0: "free for use in any project (including commercial) as long as I'm credited" | ~7:30 | No; crossfade | Strings, synth, field recordings; slow, glacial, tender | Atom |
| 2 | Unraveling | Scott Buckley | https://www.scottbuckley.com.au/library/unraveling/ | CC BY 4.0 (same wording) | ~7:24 | No; crossfade | Ambient strings and synth; suspended, slightly hopeful | Atom (also finale) |
| 3 | Orbit (4 tracks, 3 layers each) | Florian Stracker | https://florianstracker.itch.io/orbit-free-ambient-video-game-music | "can be used in any commercial video game project without the need for crediting" | Jupiter 2:10, Saturn 1:41, Uranus 1:55, Neptune 5:01 | Yes; WAV and OGG are "loopable" | Ethereal, modern ambient, space | Atom (layers) |
| 4 | How I Used To See The Stars | Lee Rosevere | https://freemusicarchive.org/music/lee-rosevere/music-for-podcasts-ambient/how-i-used-to-see-the-stars/ | "Attribution 4.0 International License" (FMA page) | 4:40 | No; crossfade | Ambient electronic; wistful, spacious | Atom |
| 5 | Cylinder Seven (also Eight 5:39, Nine 5:23) | Chris Zabriskie | https://chriszabriskie.com/cylinders/ (download: https://chriszabriskie.bandcamp.com/album/cylinders) | CC BY 4.0: "free to use in creative projects", "Credit is required" | 8:52 | No; crossfade | Slow instrumental electronic ambience (from album context; not described per track) | Atom |
| 6 | And Then We Rest | Scott Buckley | https://www.scottbuckley.com.au/library/and-then-we-rest/ | CC BY 4.0 | ~4:42 | No | "Dreamy, contemplative"; effected choir, then swelling strings | Seabed |
| 7 | Floating Cities | Kevin MacLeod | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600018 | CC BY 4.0 (stated on his FAQ; the track page is script-rendered, so I could not read the per-track line) | 3:04 | No | Somber, relaxed, mystical, calming; synths and percussion | Atom or seabed |
| 8 | Featherlight | Lee Rosevere | https://freemusicarchive.org/music/lee-rosevere/music-for-podcasts-ambient/featherlight/ | "Attribution 4.0 International License" | 7:17 | No | Long, soft ambient electronic | Seabed |
| 9 | Healing | Kevin MacLeod | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200048 | CC BY 4.0 (FAQ; per-track line not readable, same caveat) | 8:40 | No | Calming, mystical; flute, guitar, percussion, strings; pentatonic | Seabed |
| 10 | Indie Meditations (10 tracks) | YannZ (Yanni Ziangos) | https://opengameart.org/content/indie-meditations-free-music-pack | "License(s): CC-BY 4.0" | 1:28 each | Yes; "fully loopable" | Cozy, minimal; includes "the raft on the ocean" and "the beach". Softer and more melodic than the others | Seabed |
| 11 | Calm Track | pmiller | https://opengameart.org/content/calm-track | "License(s): CC0", "Public Domain, no attribution necessary" | about 4:00 | Yes; loop file supplied (OGG, 3.4 MB) | Calm, slowly evolving; I could not tell what instruments | Either |
| 12 | Contemplation | Joth | https://opengameart.org/content/contemplation-0 | "License(s): CC0" | not stated (MP3, 2.4 MB) | Tagged "loop", not confirmed gapless | "No real melody or focus here, just ambience" | Atom |

Notes on the table:
- Rows 11 and 12 are CC0 fallbacks. I do not know how they were made; OpenGameArt uploads are often synth presets, so they may sound cheaper than rows 1 to 5.

### Looked at and dropped (could not confirm, or not suitable)
- **Pixabay Music.** The license is confirmed and allows free use without credit, but it also says "You cannot sell or distribute Content ... on a Standalone basis." Committing raw MP3s to a public repo is a grey area, since anyone can pull the file. I could not open an individual track page to confirm a specific track. Not ranked.
- **Kai Engel (FMA).** The album pages say "Please check individual tracks for their respective licensing info." I could not open a track page. Not ranked.
- **Brandon Fiechter.** I could not find a license page. Dropped.
- **Purple Planet.** Only a third-party summary found (credit with a link; no remixing). Not read from the official site. Dropped.
- **YouTube Audio Library.** Official pages do not cover use outside YouTube; third-party guides disagree. Dropped.
- **OpenGameArt "Heavenly Loop" and "Ambient Relaxing Loop" (CC0).** Confirmed CC0, but the authors say they were made with ZynAddSubFX presets. That is the synth-preset sound you want to avoid.
- **OpenGameArt "Sunset Plains" (CC0, acoustic guitar and pads).** Confirmed CC0, but it is a 63 MB WAV and I cannot tell how it was made.
- **Seamless Moods Free (Cormalva).** Needs credit and says: "You cannot resell or distribute this asset pack, or any track ... as a single asset." A public repo with the files in it is likely to break that. Dropped.
- **Alex Coldfire "5 Instrumental Soundtracks".** Listed as CC BY-ND, which bars editing (cutting, looping, fading). Dropped.
- **Freesound.** Search results show a CC0 sci-fi drone (Niedec, 2:45, https://freesound.org/people/Niedec/sounds/534018), but I could not confirm the license on the page. Freesound drones suit texture layers, not a "human-made" soundtrack. Not ranked.

## Answers

### 1. How do comparable games get their ambient music?
This part is from general knowledge. I did not re-verify it in this session.
- **Commissioned composers.** The reference games all did this: Journey and Abzu (Austin Wintory), Outer Wilds (Andrew Prahlow), Monument Valley (Stafford Bawler), Mini Motorways (Disasterpeace). The score is part of the game's identity.
- **Adaptive layering.** Journey and Alto's Odyssey are well known for music that changes with place and pace. The usual method is stems (separate layers of one piece) that fade in and out with game state.
- **Licensed libraries and free packs.** Small web and jam games use CC0 and CC-BY packs from OpenGameArt, itch.io and artist sites. This is the realistic route for a free hobby game. Artists such as Scott Buckley, Kevin MacLeod, Chris Zabriskie and Lee Rosevere publish their work under CC-BY so that games can use it for a credit.

### 2. Can we "replicate" the music of those games?
This is not legal advice.
- **Not allowed:** copying the recordings, or copying the melodies, harmonies or distinctive arrangements. Re-recording a tune note for note is still copying the composition. A free, non-commercial game gets no exemption for that.
- **Allowed:** music "in the style of". Style (slow pads, sparse piano, warm strings, a sense of space) is not protected. What is protected is the specific expression: the actual tune and the recording.
- **In practice:** brief a composer, or choose a track, by mood and instruments ("slow strings, field recordings, no beat"). Do not hand anyone a game track and say "make this". Avoid copying any recognizable phrase or arrangement.
- **Sound-alikes** are exactly where claims happen. Stay with tracks whose license you hold, and keep the license text with the files.

### 4. Free packs with stems or separate layers
- **Orbit** by Florian Stracker is the one I confirmed: https://florianstracker.itch.io/orbit-free-ambient-video-game-music . Four ethereal ambient tracks, each split into three layers ("designed for dynamic and on-the-fly adjustment in-game"). WAV and OGG are "loopable", with an instruction on how to implement. No credit needed. The zip is **850 MB** (WAV), so re-encode only the layers you use. Tags: stems, space, ambient.
- **Mapping to the atom:** layer 1 for void (outer haze), layer 2 for orbital (electron clouds), layer 3 for nucleus. All layers of one track play in sync from the same start time; only the gains change.
- **Open question:** the page does not say whether you may put the raw files in a public repo. It says "free download" and "DRM Free". Re-encoded, game-only copies are the safe reading. Message the artist if you want it in writing.
- **Seen but not confirmed:** *The Walls Remember* (Mapumitradufe, interactive stems, dark fantasy) and *Minecraft Themed - The Mason's Ledger* (separate melody and ambience; contradictory license text). Neither fits.
- **Alternative to layers:** *Indie Meditations* (row 10) has 10 loops at one tempo and key (120 BPM, centered on F), so you can crossfade between them by location. This is "locations by track", not stems.

## Sources
License pages I read:
- Scott Buckley, using this music: https://www.scottbuckley.com.au/library/using-this-music/
- Scott Buckley, FAQ: https://scottbuckley.com.au/library/faq
- Scott Buckley track pages (via site API for descriptions and file sizes): https://www.scottbuckley.com.au/library/penumbra/ , https://www.scottbuckley.com.au/library/unraveling/ , https://www.scottbuckley.com.au/library/and-then-we-rest/
- Chris Zabriskie, use my songs: https://chriszabriskie.com/use/
- Chris Zabriskie, Cylinders: https://chriszabriskie.com/cylinders/
- Kevin MacLeod, FAQ: https://incompetech.com/music/royalty-free/faq.html
- Kevin MacLeod, catalog data (lengths, descriptions): https://incompetech.com/music/royalty-free/pieces.json
- Lee Rosevere on FMA, album: https://freemusicarchive.org/music/lee-rosevere/music-for-podcasts-ambient/
- Orbit: https://florianstracker.itch.io/orbit-free-ambient-video-game-music
- Indie Meditations: https://opengameart.org/content/indie-meditations-free-music-pack and https://yannz41.itch.io/indie-meditations-free-music-pack
- Seamless Moods Free: https://cormalvamusic.itch.io/seamless-moods-free
- OpenGameArt: https://opengameart.org/content/calm-track , https://opengameart.org/content/contemplation-0 , https://opengameart.org/content/heavenly-loop , https://opengameart.org/content/ambient-relaxing-loop , https://opengameart.org/content/sunset-plains
- Pixabay Content License: https://pixabay.com/en/service/license/
- YouTube Audio Library help: https://support.google.com/youtube/answer/3376882
