// Typography, page setup and building blocks for the PDF CV, in the site's style: its three fonts, its
// colours and the same type roles (src/layouts/Layout.astro and src/components/CvPage.astro):
//
//   Space Grotesk   the name, section titles (blue, with their icon), employers, role and subsection titles
//   Inter           all text
//   JetBrains Mono  dates (blue) and the small uppercase labels (grey), like SUMMARY or KEY ACHIEVEMENTS
//
// The layout stays one column, as in the cv repository's templates/lib/style.typ it started from: dates in a
// right-hand band, the contact line as ordinary text on page 1, a running header from page 2.
//
// The fonts ship in tools/pdf/fonts (SIL Open Font License) and the build passes only that folder to
// Typst, so the PDF comes out the same on any machine, the build server included.
#let body-font = ("Inter",)
#let display-font = ("Space Grotesk", "Inter")
#let mono-font = ("JetBrains Mono",)

// The site's light theme.
#let fg = rgb("#1b2230") // headings
#let ink = rgb("#2e3542") // text
#let muted = rgb("#555b66") // secondary text and labels
#let accent = rgb("#3468b8") // Steel cobalt: section titles, dates, links
#let hairline = rgb("#d8dce5")

#let body-size = 10pt // summary and the profile lines
#let role-text-size = 9pt // a role's description, responsibilities and achievements, and every later section
#let title-size = 12pt // role titles
#let meta-size = 9pt // company · location, under a role title
#let small-size = 8.5pt // running header, footer
#let date-size = 8pt // dates (mono)
#let label-size = 7pt // uppercase labels (mono)

#let top-margin = 24mm

// Marks the start of a part that is not a role (a section, employer or subsection heading), so a role
// before it is not shown as continued past it. Placed inside the heading's block, which carries it.
#let part-mark = [#metadata((start: false)) <role-mark>]

// A4 unless an application asks for US Letter.
#let paper-for(name) = if name == "us-letter" { "us-letter" } else { "a4" }

// Document frame: `contact` is the running header's left side from page 2 (name, and position),
// `contact-right` its right side (links). The footer has the page number and the last update.
// `lang` sets the hyphenation and quote rules; `continued`, `page-of` ("Page ", " of ", "") and `updated` (the whole
// "Last updated …" line) are the words in that language.
#let cv-document(name: "", contact: none, contact-right: none, title: none, paper: "a4", page-numbers: true, updated: none, lang: "en", continued: "(continued)", page-of: ("Page ", " of ", ""), body) = {
  set document(author: name, title: if title == none { name } else { title })

  set page(
    paper: paper-for(paper),
    // The top margin seats the running header and, under it, a continued role's title.
    margin: (x: 18mm, top: top-margin, bottom: 18mm),
    header-ascent: 20%,
    header: context {
      let page-no = here().page()
      if page-no > 1 and contact != none {
        set text(size: small-size, fill: muted)
        if contact-right == none { align(center, contact) } else {
          grid(columns: (1fr, auto), column-gutter: 12pt, align: (left + horizon, right + horizon), contact, contact-right)
        }
      }
      // A role that started on an earlier page carries on at the top of this one, unless the page opens with
      // a new part (a role, employer, section or subsection heading, each of which marks itself): its title,
      // marked as continued, just above the text.
      let marks = query(<role-mark>)
      let before = marks.filter(m => m.location().page() < page-no)
      let first-here = marks.find(m => m.location().page() == page-no)
      let opens-new = first-here != none and first-here.location().position().y < top-margin + 3mm
      if before.len() > 0 and before.last().value.start and not opens-new {
        block(above: 0.9em, below: 0em, text(font: display-font, size: title-size, weight: 500, fill: fg, before.last().value.title)
          + text(size: meta-size, fill: muted)[ #continued])
      }
    },
    footer: context {
      if page-numbers {
        set text(size: small-size, fill: muted)
        let page-no = [#page-of.at(0)#counter(page).get().first()#page-of.at(1)#counter(page).final().first()#page-of.at(2)]
        if updated == none { align(center, page-no) } else {
          grid(columns: (1fr, auto), align: (left, right), page-no, emph(updated))
        }
      }
    },
  )

  // Hyphenation off: a hyphenated break survives text extraction inside the word and defeats keyword search.
  set text(font: body-font, size: body-size, fill: ink, lang: lang, hyphenate: false)
  set par(justify: false, leading: 0.62em, spacing: 1em)
  show link: set text(fill: accent)
  set strong(delta: 200)
  show strong: set text(fill: fg)

  body
}

// A small uppercase mono label, as the site's card labels. Lightly tracked; text extraction keeps the words.
#let mono-label(title, size: label-size) = text(font: mono-font, size: size, fill: muted, tracking: 0.08em, upper(title))

// A date, as on the site: mono, blue.
#let date(d) = text(font: mono-font, size: date-size, fill: accent, d)

// Main section title: Space Grotesk in blue, with the section's icon before it, as on the site.
// Sticky: a heading never ends a page; it moves over with what it heads.
#let section(title, icon: none) = block(above: 1.6em, below: 0.75em, breakable: false, sticky: true, width: 100%)[
  #part-mark
  #set text(font: display-font, size: 15pt, weight: 500, fill: accent)
  #if icon != none { box(baseline: 18%, icon); h(0.4em) }#title
]

// A label-style section heading (the site's Summary): mono, uppercase, grey.
#let label-section(title) = block(above: 1.4em, below: 0.6em, breakable: false, sticky: true, part-mark + mono-label(title, size: 8pt))

// The site's structure inside a section, each kept with what follows it (sticky):
//   subsection: a part of a section, like Earlier or Vocational trainings and certifications, with its icon;
//   group-head: an employer above its roles;
//   label:      Role description / Key responsibilities / Key achievements / Client assignments.
#let subsection(title, icon: none) = block(above: 1.3em, below: 0.55em, breakable: false, sticky: true)[
  #part-mark
  #set text(font: display-font, size: 11.5pt, weight: 500, fill: fg)
  #if icon != none { box(baseline: 15%, icon); h(0.35em) }#title
]


#let label(title) = block(above: 0.75em, below: 0.35em, breakable: false, sticky: true, mono-label(title))

// The name, then the position (a position CV) and the headline, as in the site's profile card.
#let name-block(name, positioning, position: none) = {
  block(below: 0.45em)[
    #set text(font: display-font, size: 26pt, weight: 700, fill: fg, tracking: -0.02em)
    #name
  ]
  if position != none and position != "" {
    block(above: 0.55em, below: 0.4em)[
      #set text(font: display-font, size: 14pt, weight: 500, fill: accent)
      #position
    ]
  }
  if positioning != none and positioning != "" {
    block(above: 0.5em, below: 0.6em)[
      #set text(size: 11pt, fill: fg)
      #positioning
    ]
  }
}

// Content left, dates right, on a shared baseline.
#let entry-row(lhs, rhs) = grid(
  columns: (1fr, auto),
  column-gutter: 12pt,
  align: (left + bottom, right + bottom),
  lhs,
  rhs,
)

// An employer, with its whole tenure on the right.
#let group-head(name, dates: none) = block(above: 1.4em, below: 0.15em, breakable: false, sticky: true)[
  #part-mark
  #entry-row(text(font: display-font, size: 12.5pt, weight: 700, fill: fg, name), if dates != none { date(dates) })
]

// Role heading: title and dates, then company · location.
#let role-head(title, company, dates, location: none) = {
  // Sticky: a role's heading stays on the page with its first line.
  block(above: 1.2em, below: 0.5em, breakable: false, sticky: true, width: 100%)[
    // Marks where the role starts, for the "(continued)" line on the pages it runs on to (cv-document).
    #metadata((start: true, title: title)) <role-mark>
    #entry-row(
      text(font: display-font, size: title-size, weight: 500, fill: fg, title),
      date(dates),
    )
    #let sub = ()
    #if company != none and company != "" { sub.push(company) }
    #if location != none and location != "" { sub.push(location) }
    #if sub.len() > 0 {
      block(above: 0.4em, below: 0em, text(size: meta-size, fill: muted, sub.join([ #sym.dot.c ])))
    }
  ]
  // Explicit space: the company line's own margin collapses into the block's edge.
  v(0.4em, weak: false)
}

// Bullets with the marker hanging; each line kept whole across a page break.
#let bullets(items) = if items.len() > 0 {
  set list(marker: text(fill: muted)[•], indent: 0pt, body-indent: 0.6em, spacing: 0.5em)
  list(..items.map(item => block(breakable: false, item)))
}

// A plain comma-joined run (the trainings).
#let inline-list(items) = if items.len() > 0 {
  block(below: 0.3em)[#items.join(", ")]
}

// A row of title and dates (Earlier, Education, Volunteering).
#let record-row(lhs, rhs) = block(above: 0.55em, below: 0.3em, breakable: false, width: 100%)[
  #entry-row(lhs, date(rhs))
]
