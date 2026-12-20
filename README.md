# Folio

Explore your Logos library on virtual bookshelves in a desktop browser. Browse familiar commentary sets, rediscover books and gather resources into rooms for study projects.

![Twelve ESV Expository Commentary volumes on a Folio shelf](output/ESV-Expository-Commentary.png)

## Start from a fresh clone

With a current version of Node.js installed, run these commands in the repository folder.

```sh
npm ci
npm start
```

Open [Folio](http://127.0.0.1:4317/) and choose **Import library** to load a full Logos XML export. You can also [explore the spine guide](http://127.0.0.1:4317/Spine-Guide.html) before importing. The repository excludes personal catalogues, room backups and generated HTML. See [Build from source](#build-from-source) for offline and print editions.

## Open the library

After building, double-click **Folio-blank.html** to open the offline app. It starts with no embedded catalogue and remembers its last import in the browser.

If you built a personal edition, double-click **Folio.html** to open it. **Keep this file private.** It contains the full export, including any tags and ratings.

Explore **Spine-Guide.html** without importing anything, or generate the printable A4 guide at `output/pdf/Folio-Spine-Guide.pdf`. These editions work independently of the personal library.

Folio also runs at [the local preview address](http://127.0.0.1:4317/) while the preview server is running. Choose one way to open it and keep using that location. Opening the HTML file, using the preview server, switching browsers and moving the file can give you separate workspaces.

## Take a first look

These links open the local preview server. Counts and available sets vary with your library.

- **[Create a Romans study](http://127.0.0.1:4317/#new-room/Romans)** opens the room form with direct matches from your library. Change the name or colour, then choose **Create room**. Use **Add books** to select or remove titles in bulk.
- **[Browse Romans](http://127.0.0.1:4317/#scriptures/Romans)** shows books identified by title or biblical subject. A separate shelf suggests wider reading. Adding all matches to a room includes direct matches across all pages.
- **[Tyndale Commentaries](http://127.0.0.1:4317/#series/Tyndale%20Commentaries)** shows the set in biblical order with plum Old Testament and forest-green New Testament designs.
- **[New American Commentary](http://127.0.0.1:4317/#series/New%20American%20Commentary)** and **[ESV Expository Commentary](http://127.0.0.1:4317/#series/ESV%20Expository%20Commentary)** show numbered sets. The numbers follow the print editions, so there can be gaps.
- **[Discover](http://127.0.0.1:4317/#discovery)** includes authors with a single book, publications before 1900, books outside automatic rooms and other ways to rediscover your collection. Add a book to your desk to get suggestions from shared authors, Bible books and topics.

## Browse and gather books

One resource can belong in several rooms. **All books** is the complete inventory. **Topics** come from Logos subjects. **Themes** and automatic rooms are inferred from metadata, so they can miss books or include unexpected titles. Folio does not search the full text or track what you have read in Logos.

Use the search field to look across your entire library. Select **On original shelves** to highlight matches among neighbouring books. **Filters** combine criteria such as author, publisher, Bible book, topic, series, language and licence. The page selector and size controls sit above the shelves.

Hover or focus a spine to read the title. Select it to inspect the book, follow a related title, open it in Logos or add it to several project rooms. You can also drag spines to the study desk or to rooms in the sidebar. **Save as room** copies the desk selection into a project. Removing books from a project or clearing the desk leaves the catalogue intact.

| Shortcut | Action |
| --- | --- |
| Ctrl K or Cmd K | Search the full library |
| Arrow keys | Move between spines and shelves |
| Home or End | Move to the first or last spine on a shelf |
| Enter | Inspect the focused book |
| D | Add to or remove from the desk |
| R | Add the focused book to a project room |
| Shift-click or Shift-Enter | Open in the preferred Logos app |
| Escape | Close a dialog or clear the search |

**Settings → Compare layouts** offers a bookshelf, room directory and reading table. Use the arrows to switch and the close button to keep the selected layout.

## Update and back up

1. In the Logos desktop Library, clear filters, select all resources, choose **Print/Export → Spreadsheet (Excel, etc.)** and save the XML. Keep the original file.
2. In Folio use **Import library**. Drop the file or select it, check the added, updated and removed counts, then confirm. A fresh full export replaces the previous catalogue. Repeated IDs are merged. A filtered export would remove books that are missing from it.
3. Saved room and desk membership follows Logos resource IDs. If a book disappears, its reference is kept so it can return on a later import. The embedded XML in the original HTML file stays unchanged.
4. Use **Settings → Save backup** to download a JSON file containing room names, descriptions, colours, book IDs and desk membership. **Restore** previews a merge, keeping existing selections and combining rooms with matching names. The backup excludes the library, preferences, binding designs and uploaded photos.

The latest imported catalogue and spine photos use IndexedDB. Rooms, the desk and settings use browser local storage. Keep your XML, backup and original photos separately. Clearing browser data can remove this information.

## Spine guide

Choose **[Spine guide](http://127.0.0.1:4317/#spines)** in the sidebar. From a book, use **Spine artwork → View design and references**. In the blank edition, you can explore the guide before importing. Search by name, initials, book, author or a colour in the design notes. Select a design to see a larger drawing, colour values, reference volumes, public sources and any matching books on your shelves.

- **In my library** and **Outside my library** compare the guide with the current export. **Missing designs** groups unmatched commentaries by series or title. The independent guide has no ownership information.
- **3+ volumes** counts distinct books in a series. A photo with five readable spines counts as five books. Two views of a single volume still count as one book. **3+ spines** counts only volumes seen from the spine.
- **Cover studies** use the jacket as a guide to likely colours and composition. A printed spine can differ. **Needs more evidence** shows draft series with fewer than three distinct examples. An individual work is recorded separately and may have a single reference.
- **Print** prints the current selection. The saved PDF lists every design in alphabetical order. Each card links to a source when a public one is available. Bookseller listings may change.

The guide covers the [Best Bible Commentaries series chart](https://www.bestbiblecommentaries.com/commentaries-comparison-chart/) and [whole-Bible chart](https://www.bestbiblecommentaries.com/one-volume-bible-commentary-comparison-chart/), plus additional series and individual works. The [Best Commentaries catalogue](https://bestcommentaries.com/series/), publishers and booksellers provided visual references. Folio draws each spine locally from the recorded cues. Opening the guide does not download photographs.

### Add or refine a series with a photograph

Choose **Add a design** or select **Copy request** on a design or missing series. Paste the request into Codex and attach a photograph. You can also send a photo directly with this prompt.

> $folio-spines Update this series from the attached shelf photo. Keep the picture private and rebuild the guide.

A straight-on picture of three different volumes from the same edition is ideal. A single spine or cover is enough to start. Include the series name if the lettering is hard to read. This also works for a series you do not own. The request button only copies text. Folio never sends the photograph or the library to Codex.

To install the [Folio Spines skill](skills/folio-spines/SKILL.md), copy the whole `skills/folio-spines` directory into [Codex’s user skills directory](https://developers.openai.com/codex/skills/) at `~/.agents/skills/` and open this project. Restart Codex if the skill is missing from the picker.

## Personal artwork and Logos links

The export contains catalogue metadata. It includes neither spine art nor physical dimensions. Folio draws stable, approximate spines using the title, author, series, publisher and edition cues. Some titles are shortened on the spine. Select **Spine artwork** inside a book to change a series design or supply a portrait JPG, PNG or WebP cropped to that book’s spine. A photo takes priority over the series design.

Generated cover designs work offline. **Look up cover on Logos** requests the selected resource ID from the Logos cover service. Automatic cover lookup is off by default. Availability varies. The XML is processed locally.

**Logos web** is the initial quick-open choice. The desktop button uses the [Logos resource protocol](https://community.logos.com/wiki/reading-and-navigating/hyperlinks/). The desktop app must handle that protocol. The web app may require sign-in. Opening books depends on your Logos access, and some interactive tools or datasets may have different support. Folio includes no book text.

## Build from source

The library viewer lives in `prototype/`. With a current Node.js installation, use the following commands in this folder.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run guide:pdf
npm.cmd start
```

The build verifies the [design data](prototype/spines/), renders the previews to check their SVG and produces the guide, the blank file and, when `libraries/LogosLibrary-2026-12-19.xml` is present, the personal file. The optional `guide:pdf` command rebuilds the HTML and prints the independent guide with Edge, Chrome or Chromium. Set `FOLIO_BROWSER` to the browser executable if necessary. The start command rebuilds and serves only the generated HTML on `127.0.0.1:4317`. Stop that command with Ctrl C. The standalone files work without Node.js.

For direct comparisons, open [Bookshelf](http://127.0.0.1:4317/?variant=A), [Room directory](http://127.0.0.1:4317/?variant=B) or [Reading table](http://127.0.0.1:4317/?variant=C) while the server is running.

The [prototype spec](.scratch/visual-library/spec.md) records scope and design references. The [glossary](GLOSSARY.md) defines the language used in the project.
