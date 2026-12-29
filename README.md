# Learn Piano The Hard Way

A piano and sheet-music course in the style of the "Hard Way" books: read, play, check, fix, drill.
Forty exercises are planned. Exercises 1 to 5 are written.

## Run it

    docker compose up -d --build

Open http://localhost:8080 on that machine, or http://<its-name>.local:8080 from another device on the same network.
There is no login, so keep it on your home network. Run the same command after pulling changes.

It is a static site with no build step and no outside requests. Any web server can serve `site/`.

## Where things are

- `site/course.js`: the outline and every exercise. Scores are in [ABC notation](https://abcnotation.com).
- `site/app.js`: pages, playback, on-screen keyboard and reading test.
- `site/style.css`: styling, light and dark.
- `site/vendor/`: abcjs 6.7.3 (notation) and fonts, with their licences.

An outline entry becomes a live exercise once it has a `score` and the other fields used by exercises 1 to 5.

Progress and notes are kept in the browser, tied to the address you open. Use the same browser and address each time.
