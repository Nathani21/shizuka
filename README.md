# shizuka

![Tests](https://github.com/Nathani21/shizuka/actions/workflows/tests.yml/badge.svg)

A quiet pixel-art koi pond in your browser. The name (静か) is Japanese for "quiet".

**Live:** https://shizuka-nathani.vercel.app

Open it and watch, or tap the water to feed the koi. Press **F** for Ambient mode: fullscreen, with nothing but the pond.

![The pond on a sunny day, with thirteen koi, lily pads and the toolbar](docs/pond.png)

| Sunset | Moonlight, with rain |
| --- | --- |
| ![The pond at sunset, in warm orange](docs/sunset.png) | ![The pond by moonlight, with ripples from the rain](docs/moonlight-rain.png) |

## Privacy

No accounts, cookies, analytics or visit counter. Your settings are saved in your own browser and never sent anywhere. The site's security policy also stops the page from connecting to any other server.

## Features

- **Koi:** 1 to 30 of them (13 by default) in five varieties: Kohaku, Sanke, Showa, Ogon and Asagi. Every koi gets its own pattern
- **Small fish:** three schools that swim together and dart away from the koi
- **Feeding:** nearby koi turn and race for the food. What they don't eat sinks after 20 seconds
- **Weather:** Sunny, Overcast, Deep clear, Mist, Sunset and Moonlight, plus rain you can turn on in any of them
- **Sound:** soft water and rain, off until you turn it on
- **Settings:** choose how many lily pads, lotus flowers and how much duckweed there is, and recolour the koi and the water
- **Remembers your choices:** the number of koi, weather, rain, plants and colours are the same when you come back. The patterns and plant layout are new each visit
- **Less motion:** if your device asks for reduced motion, the pond is a still picture and feeding is off

## Controls

| Key | Button | What it does |
| --- | --- | --- |
| F | Ambient | Fullscreen with the toolbar hidden |
| H | Hide UI | Hides or shows the toolbar |
| Space | Scatter | Startles the fish |
| E | Feed | Drops food somewhere in the pond |
| M | Sound | Sound on or off |
| W | Weather menu | Next weather |
| R | Rain | Rain on or off |
| + and - | + and − | More or fewer koi |
| S | Settings | Opens or closes the settings (Esc closes them too) |

Tap or click the water to drop food there. When the toolbar is hidden, a tap brings it back.

## Run it locally

You need [Node.js](https://nodejs.org) 26.

```
git clone https://github.com/Nathani21/shizuka.git
cd shizuka
npm ci
npm run dev
```

Then open the address it prints.

## Run the tests

```
npm test
```

236 tests cover the pond's logic, the page and the security headers. `npm run build` type-checks the code and builds the site. GitHub Actions runs both on every pull request.

## How it works

It's TypeScript and one `<canvas>`, built with Vite. There's no framework, and no other library ships with the page.

- **Pixels:** the pond is drawn about 180 pixels tall on a laptop, then scaled up by a whole number, so every pixel stays a sharp square
- **Water:** each pixel gets a brightness from the light lines, the sunlight and the distance to the edge, then snaps to one of 8 shades. That gives the banded look
- **Koi:** each one is a chain of 10 points. The head steers, and the body follows and bends behind it
- **Small fish:** they follow three simple rules (keep apart, line up, stay together), known as boids
- **Weather:** a different set of water colours, plus a colour wash over the finished picture
- **Sound:** the water and rain are made in code when you turn the sound on, so there are no audio files

The logic lives in small modules in `src/` that never touch the page. Time and randomness are passed in to them, so the tests are repeatable. `main.ts` connects them to the page, and `player.ts` plays the sound.

## Credits

Inspired by a pixel-art koi pond video. All the code and art here were made for this project.

## License

[MIT](LICENSE)
