// The site's share image (og:image, 1200 × 630 at 144 ppi): what a link to ladiric.me shows in LinkedIn,
// Slack, Teams, messengers and search results. Made by Typst from the CV's own data on every build
// (src/pages/og.png.ts), with the PDF's fonts, so it never goes out of date.
#import "../pdf/style.typ": fg, muted, accent, hairline, body-font, display-font, mono-font

#let data = json(bytes(sys.inputs.at("data", default: "{}")))
#let bg = rgb("#f4f5f8")
#let dot = rgb(52, 104, 184, 30)

#set page(width: 600pt, height: 315pt, margin: 0pt, fill: bg)
#set text(font: body-font, fill: fg)

// The site's dot pattern, on its 11pt (22px) grid.
#place(top + left, rect(width: 100%, height: 100%, stroke: none, fill: tiling(size: (11pt, 11pt), place(dx: 4.9pt, dy: 4.9pt, circle(radius: 0.6pt, fill: dot, stroke: none)))))

// The profile card, like the CV page's.
#place(top + left, dx: 36pt, dy: 36pt, block(
  width: 528pt,
  height: 243pt,
  fill: white,
  stroke: 0.5pt + hairline,
  radius: 8pt,
  inset: (x: 30pt, y: 28pt),
)[
  #stack(
    spacing: 0pt,
    box(clip: true, radius: 7pt, image("../../public/favicon-512.png", width: 34pt)),
    v(22pt),
    text(font: display-font, weight: 700, size: 34pt, tracking: -0.02em, data.at("name", default: "")),
    v(12pt),
    block(width: 440pt, par(leading: 0.55em, text(size: 13pt, fill: muted, data.at("headline", default: "")))),
  )
  #place(bottom + left, text(font: mono-font, size: 9pt, fill: muted, data.at("location", default: "")))
  #place(bottom + right, text(font: mono-font, size: 10pt, fill: accent, "ladiric.me"))
])
