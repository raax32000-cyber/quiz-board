# Quiz Board

Build your own categories of quiz questions and host team quiz games on a points board, with a timer, lifelines and live scores.

Inspired by https://sbaqkm.com

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Create categories of questions worth 200, 400 or 600 points; admins can share categories with every member, and members can hide shared ones.
- Set up a game with 2–6 named teams, 6 playable categories, a timer and the lifelines you want.
- Host the board: open a question, run the countdown, show the answer, award points, use lifelines and correct scores until a winner is shown.
- See your games newest first, resume one where it stopped, view final scores or delete it; boards avoid questions you have already played.

Left out: accounts and sign-in, which your Gateway handles; mobile apps; paid plans; a ready-made question library; a second screen for players; spreadsheet import; pictures and audio in questions; extra lifelines beyond the five.

## Setup

- Install: `pnpm install`
- Run locally: `pnpm dev`
- Test: `pnpm test` for the game rules; `checks/` holds the browser and API suites run against a packaged release.
- Deploy: `pnpm run deploy` to your EveryApp Gateway. The app needs no secrets or settings; its D1 database is created and migrated on deploy.

## Limitations

- One screen: the host runs the game; players don't follow along on their own devices.
- Questions are text only.
- A category needs 2 questions at each of 200, 400 and 600 points before it can go on a board.
