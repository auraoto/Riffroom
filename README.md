# Riffroom 1.2

**English** · [Русский](README.ru.md)

Riffroom is an offline music studio for acoustic guitar, electric guitar, bass, piano and drums. Build a chord progression, add a melody, and export your arrangement as audio or MIDI.

**New in 1.2** — [Piano](#piano) adds live playing, keyboard recording and a piano roll. Mix the part with other instruments, save it in the project and export to WAV or MIDI.

![Piano in dark mode with bass and drums on bar two](screenshots/piano-en.png)

**AI control since 1.1** — Use Codex or another assistant over the Model Context Protocol (MCP) to arrange tracks, edit individual parts and control playback in Riffroom.

## Run on Windows x64

Start **Riffroom.exe**. You can move the EXE to its own folder. The interface, sounds, font and WebView2 loader are embedded. The application extracts its loader into a temporary subfolder of `%LOCALAPPDATA%\Riffroom` and removes it on normal exit.

Windows needs [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). If the app reports a missing runtime, install the Evergreen Runtime and launch again. The release ZIP includes documentation and license files.

English is the default. Choose **RU** or **EN** in the top bar to save your project and reload the interface. Use the moon or sun button to switch themes.

Run `node tools/build.mjs` to create **Riffroom.html**, a standalone version for Edge or Chrome. Browser and Windows versions have separate local saves. Use a JSON project to move your work between them.

## Control Riffroom from Codex or another MCP client

The Windows EXE also works as a local MCP server over standard input/output. Start Riffroom normally and click **MCP → Allow control for this session → Done**. Keep the window open. The green dot indicates that access is enabled. Turn the switch off or close or reload the window to revoke access.

### Codex CLI

To register the server in Codex, run this once in PowerShell in the folder containing the EXE. If you move the EXE, update the registered path.

```powershell
codex mcp add riffroom -- (Resolve-Path .\Riffroom.exe).Path --mcp
codex mcp get riffroom
```

Restart Codex if needed. To unregister, run `codex mcp remove riffroom`.

### Other MCP clients

Choose a local server with the `stdio` transport. In Riffroom, click **MCP → Copy JSON**. If your client uses `mcpServers`, merge the `riffroom` entry into its existing server settings. Replace the sample path with the absolute path to your EXE.

```json
{
  "mcpServers": {
    "riffroom": {
      "command": "C:/Apps/Riffroom/Riffroom.exe",
      "args": ["--mcp"]
    }
  }
}
```

### Check the connection

Ask your assistant “Use the riffroom server’s `get_project` tool to report the project title and tempo without changing anything.” Compare the response with the Riffroom window. If the server is registered but the project is unavailable, check the green dot and the path to the running EXE. Enable access again after restarting Riffroom.

Try “Use riffroom to read my project, set the tempo to 100 BPM, add a five-string bassline and a rock beat under the existing chords, then play the mix.” The server exposes 14 tools including `get_project`, `arrange`, individual track editing, playback, undo and MIDI download. One `arrange` call is one undo step. The server has no arbitrary file or shell commands. MIDI uses the normal download flow.

Access is off by default. While enabled, local software running the same EXE can read and modify the project. Only enable it for trusted clients. An external AI service may receive project data through its client. Edits are autosaved. Export a JSON copy before large changes. The HTML version does not expose MCP.

## Play your first track

1. Create a chord progression or, if the demos are included, choose **Projects → After Hours** for a four-bar arrangement. **Band demo.wav** is its audio preview. **Пример.json** is a guitar study.
2. Press **Space** to play or pause, **Esc** to stop and **L** to toggle looping. Adjust the BPM or turn on the metronome to practise.
3. Click the track title to rename it. Use **Ctrl + Z** to undo and **Ctrl + Y** to redo.

## Guitar

![Acoustic guitar and chord editor](screenshots/guitar-en.png)

Choose **Acoustic** or **Electric**. On electric guitar, raise **Distortion** from 0% for a heavier sound. Click or drag across the fretboard. Play open strings to the left of the nut. Arrows reveal frets up to 22. Standard tuning runs from low E to high E (E A D G B E).

- **Chords** — click a shape to append it. **More** opens all 96 shapes. Click a sequence card to edit it or drag it to reorder. A circle marks an open string, a cross a muted string. Finger numbers appear on the fretboard.
- **Notes** — choose a duration and octave, then click keys or the fretboard. Click a step to edit it. Use **Rest** for silence.
- **Tabs** — select a cell and type a fret from 0 to 22. Click again to choose a fret visually. Arrow keys move the cursor and Delete clears a cell. Notes in one column play together. Clicking the fretboard advances the cursor.
- Notes and Tabs edit the same melody. Enable **With chords** to repeat the chord progression under it. Return to Chords to play the accompaniment alone.

### Strumming and split bars

Choose a pattern under **Strum**. The small play button previews a bar. A dashed line marks a chord change. In **Split six-stroke**, the change follows the first two downstrokes (↓ ↓ | ↑ ↑ ↓ ↑). **Split eight-stroke** also changes after two downstrokes.

To split just one bar, use a regular strum for the sequence. Click one card, enable **Split chord**, select a split pattern and edit each diagram. Preview with the speaker and save. Am — [F | Dm] — C — G takes four bars. Moving the card keeps both chords and a copy of the pattern. Turning the split off keeps the first chord.

A global split pattern pairs adjacent ordinary cards. An unpaired card or a card with its own split takes a full bar.

### Custom patterns

Click **+** beside the strum name or copy a library pattern. Choose 8 or 16 steps. Pick down, up, mute, bass, skip or one of the three upper strings, then click individual steps. A skip lets notes ring. Mute stops them. Click a matching stroke again to erase it.

For a split, choose the chord change step and leave at least one stroke on each side. Name, preview and save your pattern. The project includes the selected pattern. Other saved patterns remain in the local library.

## Bass

Choose **4 strings** (E1 A1 D2 G2) or **5 strings** (B0 E1 A1 D2 G2). Switching to four strings prompts you before raising low notes or phrases by an octave.

Choose a root and groove in **Bassline**. Click a root, fifth or octave to place a note. Click again for a rest. **+ Phrase** copies the selected eight steps to the end. Change the root to transpose the copy. A new groove replaces the selected eight steps. Notes and Tabs edit the same bassline, including other pitches and durations.

Use **From chords** to build a bassline that follows guitar changes, including split bars. This replaces the bassline and enables **With guitar**. You can edit the result freely. Regenerate it to follow later chord changes. Accompaniment uses the last guitar with a clean sound and repeats to the end of the bassline.

## Piano

Choose **Piano** between Bass and Drums. To get started, open a project with chords and click **From chords**. This copies the harmony, including changes within split bars. The original guitar part stays intact. Repeat the import after editing the chords to update the piano part.

| Action | How |
| --- | --- |
| Play | Click the on-screen keys or use **A W S E D F T G Y H U J K**. Hold several keys for chords. **Z** and **X** shift the keyboard across A0–C8. |
| Record | Add bars, choose a note length and press **Record**. Each onset snaps to the nearest sixteenth. Turn on **Loop** to layer notes over multiple passes. |
| Edit | Click the grid to add or remove a note. Drag right to set its length. **Alt + drag** moves a note. Stack notes vertically to play them together. |
| Shape dynamics | Set **Velocity** for new notes. **Shift + click** applies it to an existing note. Hold **Shift** while playing for an accent. |
| Sustain | During playback, **Sustain** holds a note until the next strike on that key or the end of the bar. When playing live, switch it off to release the pedal. |
| Mix | Select backing parts at the top and **With drums** below. In Drums, enable **Piano**. Piano has its own level and MIDI track. |

Duplicate, delete or drag bars to arrange the part. Limits are 128 bars, 128 notes per bar and 4,096 notes per part. Each note ends within its bar.

Try asking your MCP client “Copy my current guitar chords to piano and open the piano roll.” The `arrange` tool accepts `piano.fromChords`, `piano.bars`, `view: "piano"` and `drums.piano`. Read the part with `get_project` and `section: "piano"`.

## Drums

![Drum editor and mixer with piano enabled](screenshots/drums-en.png)

Choose an acoustic or electronic kit. Play the pads with the mouse or **A S D F G H J K** for kick, snare, closed hat, open hat, high tom, floor tom, ride and crash.

1. Choose a groove or fill for the selected bar. Select **Soft**, **Normal** or **Accent** and click or drag across the 16-step grid. Click a matching hit again to erase. Right-click or Shift-click for an accent. A closed hi-hat cuts off an open one.
2. Enable **Loop**, click **Record pads** and play along. Hits snap to the nearest step. End recording to keep listening or stop playback. Swing delays every second sixteenth note.
3. Set individual levels in the mixer. **M** mutes a lane and **S** isolates it. Adjust **Drum level** for the whole kit.
4. Duplicate, add or drag bars to arrange up to 128 bars. **Clear bar** empties one bar. **Clear** resets the drum sequence.
5. Enable **Chords**, **Bass**, **Melody** or **Piano** after creating those parts. Shorter parts repeat to the length of the longest part, rounded up to a whole bar. In guitar or bass mode, enable **With drums** to add the drum sequence.

## Save and export

**Projects** opens the local library. Search by name, click a row to load it, or use **New project** and **Duplicate**. Riffroom keeps the previous autosave and saves each project separately, including the loop setting. The current project appears first.

![Project library](screenshots/projects-en.png)

Use **Projects → Import JSON** to add one or more files as independent copies. The trash button beside the title deletes the current project after confirmation. The same button in a row deletes that entry. Deleting a project cannot be undone and leaves exported files untouched.

The library is local to this app or browser profile. The Windows profile is in `%LOCALAPPDATA%\Riffroom\Profile`. Use **Export** for a permanent copy.

| Format | Contents |
| --- | --- |
| JSON | All parts, selected patterns and settings. Use Projects → Import JSON to add a copy. |
| WAV | One pass of the current mix, including effects and volume, without metronome or looping. Mono PCM, 44.1 kHz, 16 bit. |
| MIDI | Standard MIDI File 1 with tempo, pitch, timing and dynamics. Parts use separate tracks. Drums use channel 10. The sound depends on the receiving synthesizer. |

The editor supports 256 chord cards and 1,024 steps per melody or bassline.

## Build from source

Open `index.html` for the split source version. The audio engine uses Web Audio. HTML builds require Node.js with no additional packages. For the Windows x64 build, install PowerShell 7, LLVM-MinGW with `clang++` and `windres`, and the Microsoft.Web.WebView2 NuGet SDK. The script defaults to version 1.0.1901.177 in the local NuGet cache. Pass `-WebView2Sdk` to select a different unpacked SDK folder.

```powershell
node tools/build.mjs
.\tools\windows.ps1
```

The Windows script rebuilds the HTML, embeds the loader and writes `Riffroom-win-x64` and `Riffroom-win-x64.zip`.

## Credits

- [VSCO Community Edition upright piano](https://github.com/sgossner/VSCO-2-CE/tree/master/Keys/Upright%20Piano) by Simon Dalzell (Ivy Audio) and Versilian Studios, CC0. Two dynamics were trimmed, normalized and converted to mono MP3.

- The Windows MCP adapter uses [JSON for Modern C++](https://github.com/nlohmann/json) 3.12.0 by Niels Lohmann (MIT). See `JSON-LICENSE.txt`.

- [Drum samples](https://github.com/backmeupplz/drumkit-kits) include Virtuosity Drums by Versilian Studios and Karoryfer Samples (CC0) and LM-2 by Oramics/Sampled (public domain). The recordings were trimmed, converted to mono, level adjusted and encoded as MP3.
- Guitar and bass samples by Iowa and Karoryfer from Nicholaus Brosowsky’s [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) are licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Playback adjusts pitch and volume and applies effects. See `Samples-license.txt`.
- [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) uses the SIL Open Font License 1.1. See `Manrope-OFL.txt`. WebView2 terms and notices accompany the Windows package.
