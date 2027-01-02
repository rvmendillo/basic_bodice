# UI audit for 1.55.0 (1 January 2027)

**How:** `npm run audit:ui` opens every view, sheet and Studio page with a made-up atelier, on an iPhone SE and an iPad Pro 11, upright and on its side, light and dark: about 1,200 screens in a little over a minute. It measures what a person would notice (`tests/e2e/inspect.mjs`): text cut off or running off the side, an amount or a word broken over two lines (also with every amount in the millions), buttons under 44 px or under one another, the end of a page under the tab bar, writing under 11 px, page errors, and axe's rules (contrast among them). The pages that need two phones are measured in the two-phone browser test. Then pictures of the screens were looked at: that found what no rule measures.

**State:** 0 findings left.

| # | Where | Found | Fixed |
|---|---|---|---|
| 1 | Studio, every page, Safari | A redraw (a sync, something recorded) threw the reader to the top of the page | The page keeps its height while it is exchanged (`kit.js` `put`); measured in both engines |
| 2 | Costing, Safari | "Quote at ₱…" tapped right after typing did nothing: the page moved one line under the finger. What was missing was said and wiped in the same moment | Figures are written into the text that is there (`kit.js` `say`); the focus moves before the message shows |
| 3 | Designer › Styles | The drawings of the drafted styles stayed empty the first time, until something was tapped (also in the live version) | Drawn again once the styles' code has loaded |
| 4 | Designer › Spec | A tap on the next size rule was lost after typing one; the fields were unstyled boxes | The same fields stay; styled as everywhere |
| 5 | Quotation PDF | "Peña" printed as "Pe?a"; "·" as "?" | The letters the PDF's fonts have are printed by their codes; the app says which letters it cannot print |
| 6 | Quotation PDF | A long e-mail address ran into the dates; a long service into its amount; the total could stand alone on page 2 | Wrapped in their columns; the last line goes with the total |
| 7 | Today, Money | Figures of seven digits broke over two lines on an iPhone | The figures size themselves to the card |
| 8 | Approved devices | A device's long name and owner were cut off in their fields | The fields take the room their labels leave |
| 9 | About | "Off: they need the app lock with Face ID" and the device ID ran off the side; hints cut off; the browser's own file button | They wrap; shorter hints; a line like the others |
| 10 | About, Profiles | "Nothing is uploaded", "on this device only": not true for a Studio that is shared | Says what goes where |
| 11 | Choose a style, dark | "From the class notes" too pale | The app's own grey |
| 12 | iPad, Dressmaker and Designer | The big title stood at the far left, the content in the middle | One column |
| 13 | Clients, Styles | Cards narrower than the groups around them | The same width |
| 14 | Quotation form | A long text was cut until one scrolled to it, and again after turning the phone | As tall as its text at once, and measured again when the width changes |
| 15 | Money | The payment form came empty (1.54.1 fills it in) | Balance, today and the method used last; also from who owes what, and after Delivered |

**Found by the line-by-line check of story 11.0** (`story-11-0-check-1-55.md`): when someone became a client was not shown; the stock's value had no report of its own; the finished garment had no place for photos; a full phone gave a technical error. All four are built.
