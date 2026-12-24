# Carousel

A small version control app that looks like a slide projector. It is the web version of `mini_git.c`, a C project that saves snapshots of a file and scrambles them with a password.

- **Snap** saves the file as a new slide in the tray.
- **Older / Newer** (or dragging the tray) moves through the saved versions.
- **Compare** shows which lines changed.
- **Restore** brings an old version back.
- **Notes** label each slide, like a commit message.
- **Cipher** steps through the scrambling one byte at a time, or plays through it.

It opens with an example file. Its password is `demo`.

## Files

| File | What it does |
| --- | --- |
| `cipher.js` | The cipher and password check, with the same names as `mini_git.c` |
| `tools.js` | Line diff, zip export and saving in the browser |
| `editor.js` | C colors, line numbers, Tab and Enter |
| `folder.js` | Working on a real folder on a computer |
| `app.js` | What each button does |
| `scene.js` | The 3D room and projector (three.js) |
| `index.html` | The page and its styles |
| `sw.js` | Keeps a copy so the app opens without internet |

## How the cipher works

A snapshot is 22 known characters followed by the file. Every byte is moved by

    shift = (password[i % len] + i) % 256

To check a password, the app unscrambles the first 22 bytes and sees if the known characters come back. Because those characters are known, this is a learning project and not real security.

## Using it with the C program

In Chrome or Edge on a computer, "Open folder" in the file list works directly on the folder that holds `mini_git.c`. Snaps go into its `snapshots` folder, and a snap made in the terminal appears in the tray by itself. The app never deletes or renames files there.

Everywhere else, "Save for mini_git.c" downloads a zip with each file and a `snapshots` folder. Unzip it next to the compiled C program and it can check and restore the same snapshots.

## Running it

Open it through any web server, for example `python3 -m http.server`. There is nothing to build. Without a folder open, files are kept in the browser on that device.
