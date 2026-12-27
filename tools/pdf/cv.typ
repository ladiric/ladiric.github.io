// The PDF CV, in the style of the cv repository's templates/cv.typ, laid out like the site: the same
// sections in the same order and under the same names (Summary, Experience with Earlier, Education with
// Vocational trainings and certifications, Volunteering, Languages, Expertise & Skills, Tools &
// Technologies, Hobbies), and inside a role the site's Role description, Key responsibilities and Key
// achievements.
//
// It gets one view's content as JSON in the `data` input, already selected by the site (src/lib/pdf.ts),
// so the PDF shows what that view shows. The site runs Typst itself, for /cv.pdf and /<position>/cv.pdf in `astro dev`
// and in the static build (src/pages/[...path]/cv.pdf.ts).

#import "style.typ" as s

#let d = json(bytes(sys.inputs.at("data")))

// A contact point with its icon (tools/pdf/icons), linked when it has a URL.
#let icon(name) = box(baseline: 12%, image("icons/" + name + ".svg", height: 0.95em))

// A Lucide icon from the site (src/icons/lucide), in a colour: blue for sections, as on the site; the text
// colour for subsections and categories.
#let lucide(name, colour: s.accent, size: 1em) = image(
  bytes(read("/src/icons/lucide/" + name + ".svg").replace("currentColor", colour.to-hex())),
  format: "svg",
  height: size,
)
#let section(title, icon) = s.section(title, icon: lucide(icon, size: 1.05em))
#let subsection(title, icon) = s.subsection(title, icon: lucide(icon, colour: s.fg, size: 0.95em))
#let point(c) = [#icon(c.icon) #if "url" in c { link(c.url, c.text) } else { c.text }]
#let spaced-dot = [#h(0.4em) #sym.dot.c #h(0.4em)]

#show: s.cv-document.with(
  name: d.name,
  // Running header from page 2: name and title on the left; LinkedIn and the website on the right.
  contact: d.header,
  contact-right: d.contact.filter(c => "url" in c).map(point).join(spaced-dot),
  title: d.title,
  paper: "a4",
  updated: d.lastUpdated,
  lang: d.lang,
  continued: d.t.continued,
  page-of: d.pageOf,
)

// A short section (up to `limit` entries) stays in one piece, heading included: it moves to the next page
// whole rather than leave a line or two behind. A longer one flows across pages, line by line.
// The block takes over the heading's space above it, which would be lost inside the block.
#let keep(count, body, limit: 4) = if count <= limit { block(above: 1.6em, breakable: false, width: 100%, body) } else { body }

// Rows of title and dates (Earlier, Volunteering).
#let rows(list) = for r in list { s.record-row(r.title, r.dates) }

// Categories with their items, as labelled paragraphs (Expertise & Skills, Tools & Technologies).
#let categories(list) = for g in list {
  block(above: 0.6em, below: 0.2em, breakable: false)[
    #if g.icon != "" { box(baseline: 15%, lucide(g.icon, colour: s.fg, size: 0.95em)); h(0.3em) }*#g.group* — #g.items.join(", ")
  ]
}

// One client assignment: project and dates, then role · client · location, a short summary, and the
// same three parts as a role.
#let assignment(a) = {
  block(above: 0.75em, below: 0.3em, breakable: false, sticky: true)[
    #s.entry-row(
      text(size: s.role-text-size, fill: s.fg, a.project),
      s.date(a.dates),
    )
    #block(above: 0.2em, text(size: s.small-size, fill: s.muted, a.sub))
  ]
  if a.summary != "" { block(above: 0.4em, below: 0.4em, text(fill: s.muted, a.summary)) }
  if a.description != "" {
    s.label(d.t.roleDescription)
    block(above: 0.3em, below: 0.5em, a.description)
  }
  if a.responsibilities.len() > 0 {
    s.label(d.t.keyResponsibilities)
    s.bullets(a.responsibilities)
  }
  if a.achievements.len() > 0 {
    s.label(d.t.keyAchievements)
    s.bullets(a.achievements)
  }
}

// An entry with its card's details (education, internship, volunteering): title — place and dates, then
// its labelled parts, a paragraph or bullets each.
#let detailed(e) = {
  // Sticky when details follow: the row never ends a page without them.
  // It marks itself like a role, so a page it runs on to opens with its title, continued.
  block(above: if e.parts.len() > 0 { 1.1em } else { 0.55em }, sticky: e.parts.len() > 0)[
    #metadata((start: true, title: e.title)) <role-mark>
    #s.record-row([*#e.title* — #e.place], e.dates)
  ]
  for part in e.parts {
    s.label(part.label)
    if part.items.len() > 0 { s.bullets(part.items) } else { block(above: 0.3em, below: 0.5em, part.text) }
  }
}

// --- Header: name, positioning, contact (location, LinkedIn and the website, with icons: no phone or email).
// Page 1 only: the headline, and above it the position when the PDF is for one.
#s.name-block(d.name, d.headline, position: d.position)
#block(below: 0.4em, text(size: s.meta-size, d.contact.map(point).join(spaced-dot)))

// --- Summary, or "Summary for <position>"
#if d.summary != "" {
  s.label-section(d.summaryTitle)
  block(d.summary)
}

// --- Experience, by employer as on the site; Earlier as its last part.
#if d.employers.len() > 0 {
  section(d.t.experience, "briefcase-business")
  for e in d.employers {
    s.group-head(e.name, dates: e.dates)
    for role in e.roles {
      s.role-head(role.title, role.company, role.dates, location: role.location)
      // The role's own text is set a step smaller and tighter than the body, under its headings.
      set text(size: s.role-text-size)
      set par(leading: 0.58em)
      if role.parallel != "" {
        block(above: 0.35em, below: 0.2em, text(size: s.small-size, fill: s.muted, emph(role.parallel)))
      }
      if role.link != "" {
        block(above: 0.35em, link(role.link, text(size: s.small-size, emph(d.t.seeDetails))))
      }
      if role.description != "" {
        s.label(d.t.roleDescription)
        block(above: 0.3em, below: 0.5em, role.description)
      }
      if role.responsibilities.len() > 0 {
        s.label(d.t.keyResponsibilities)
        s.bullets(role.responsibilities)
      }
      if role.achievements.len() > 0 {
        s.label(d.t.keyAchievements)
        s.bullets(role.achievements)
      }
      // Client assignments, grouped under the role as on the site, each indented with its own lines.
      if role.assignments.len() > 0 {
        s.label(d.t.clientAssignments)
        for a in role.assignments {
          pad(left: 1em, assignment(a))
        }
      }
    }
  }
  if d.earlier.len() > 0 {
    subsection(d.t.earlier, "history")
    set text(size: s.role-text-size)
    rows(d.earlier)
  }
}

// From here on, entries are set at the size of a role's text.
#set text(size: s.role-text-size)

// --- Education, with Vocational trainings and certifications as its last part.
#if d.education.len() + d.trainings.len() > 0 {
  section(d.t.education, "graduation-cap")
  for e in d.education {
    detailed(e)
  }
  // The trainings stay together with their heading.
  if d.trainings.len() > 0 {
    block(above: 1.3em, breakable: false, width: 100%)[
      #subsection(d.t.trainings, "award")
      #s.inline-list(d.trainings)
    ]
  }
}

// --- Volunteering
#if d.volunteering.len() > 0 {
  section(d.t.volunteering, "hand-heart")
  for v in d.volunteering {
    detailed(v)
  }
}

// --- Languages, one per line as on the site: "Hungarian — Native (CEFR C2, ILR 5)".
#if d.languages.len() > 0 {
  keep(d.languages.len(), limit: 6)[
    #section(d.t.languages, "languages")
    #for l in d.languages {
      block(above: 0.5em, below: 0.25em)[*#l.language* — #l.level]
    }
  ]
}

// --- Expertise & Skills
#if d.expertise.len() > 0 {
  section(d.t.expertise, "target")
  categories(d.expertise)
}

// --- Tools & Technologies
#if d.tools.len() > 0 {
  section(d.t.tools, "wrench")
  categories(d.tools)
}

// --- Hobbies: name and what it is.
#if d.hobbies.len() > 0 {
  {
    section(d.t.hobbies, "puzzle")
    for hobby in d.hobbies {
      block(above: 0.5em, below: 0.25em, breakable: false)[
        #if hobby.icon != "" { box(baseline: 15%, lucide(hobby.icon, colour: s.fg, size: 0.95em)); h(0.3em) }*#hobby.name*#if hobby.summary != "" [ — #hobby.summary]
      ]
    }
  }
}
