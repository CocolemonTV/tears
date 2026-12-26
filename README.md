# Tears

[![Tears](og.png)](https://cocolemon.tv/tears/)

What people read when your program breaks. Every file is letters.

```text
Dear customer,
I'm sorry.

when shop.Closed.NoLemons
    We ran out of lemons.
    You can come back tomorrow.

when "connect ECONNREFUSED {where}"
    The kitchen isn't answering.
    You can try again in a minute.

otherwise
    Something broke and it's probably my fault.
    You can write to us and we'll look.

Love,
the shop
```

It started as a joke next to [Blood](https://github.com/anomalyco/blood) and [Sweat](https://github.com/CocolemonTV/sweat). Then it turned out Blood needed it. You can [try it in your browser](https://cocolemon.tv/tears/).

## Why Blood needs it

Blood makes every function list the ways it can fail. When a program does fail, this is what you see (Blood 0.0.24, a missing file and then a port that's taken):

```text
blood failure: std.sys.IoError
blood failure: std.sys.IoError
```

The same two crashes, with Tears:

```text
Dear owner,

I'm sorry.
I couldn't find lemons.txt.
You can make one: echo 40 > lemons.txt

Love,
the shop
```

```text
Dear owner,

I'm sorry.
I couldn't use 127.0.0.1:3210. Address already in use.
You can check who else is using it.

Love,
the shop
```

`tears blood` turns your letters into Blood code: a `main` that runs your function and answers every error on its list. There is no catch-all in it, so when your program learns a new way to fail, it stops compiling until Tears has run again.

## Get started

You need Node 20 or newer. Blood is only needed for `tears blood`, and for the code half of `tears docs`.

```sh
git clone https://github.com/CocolemonTV/tears
npm install -g ./tears
tears test tears/examples/shop.tears
```

**With Blood.** Rename your `main` to `open`, give it `needs { std.sys.Host }`, then:

```sh
tears new shop.open                    # writes shop.tears, with a letter for every way it can fail
tears blood shop.tears shop.open       # turns it into letters.blood
blood build shop.letters.main -o shop
```

The first one is all guesses. Change the words, then run the second one again.

**With anything else.** Pipe the error in:

```sh
node shop.js 2>&1 | tears read shop.tears
tears read shop.tears error.log --to owner
tears read shop.tears error.log --html > 500.html
```

There is also `--json`, and `import { parse, read, html } from './tears.js'` if you'd rather call it.

## What it checks

- **Every letter says sorry.**
- **Every letter says what to do next.** One line has to start with "You can".
- **Every error gets an answer.** Leave out `otherwise` and it won't compile.
- **Nothing private slips out.** `{where}` came straight out of an error and could be a password, so it won't print until you write `hug where`.
- **You can't answer errors that never happen.** With Blood, it knows which ones can.

Even hugged, the ink runs on anything that looks like a key, a password, an email address or your name in a path: `password=~~~~`. It's a list of common patterns, so it can miss one. In letters built into a Blood program there is no such filter, and `hug` is the only guard.

## Two people, two letters

Write `Dear customer,` and `Dear owner,` in one file. The customer hears that you're out of lemons. The owner gets the file and the line.

## Tests

```text
P.S. shop.Closed.NoLemons gets "out of lemons"
P.S. "connect ECONNREFUSED 127.0.0.1:5432" gets "kitchen"
```

`tears test shop.tears` runs every P.S. for the letter above it.

## Docs

```sh
tears docs shop.tears         # an app, with what to do when it breaks
tears docs .                  # a library, no letters needed
tears docs . --strict         # exits 1 if something isn't explained, for CI
```

You get one `docs.html` with your README, any `guides/*.md`, and everything in your Blood code: what it does, which errors it can fail with, and what to do about each one. It has search (press `/`), and the names in your code and comments link to each other. It's a single file with nothing to host, so you can put it on GitHub Pages or send it to somebody.

It reads the `///` comments you already have. Here is [the one for the lemonade shop](https://cocolemon.tv/tears/examples/docs.html). It also lists what nobody has explained yet.

## The whole language

| | |
|---|---|
| start a letter | `Dear customer,` |
| required | `I'm sorry.` |
| an error by its words | `when "can't open {file}"` |
| an error by its Blood name | `when std.sys.IoError.NotFound` |
| anything else | `otherwise` |
| allow a detail | `hug file and kind` |
| the whole error | `{error}`, after `hug error` |
| sign it | `Love,` and the lines after it |
| test | `P.S. "the error" gets "some words"` |
| comment | `-- like this` |

[Tested on every change](https://github.com/CocolemonTV/tears/actions) with Blood 0.0.24 on macOS, Linux and Windows. [Sweat has an example](https://github.com/CocolemonTV/sweat/tree/main/examples/blood) that uses all three.

Not affiliated with Blood. [MIT licensed](LICENSE).
