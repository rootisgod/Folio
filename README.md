# Folio

Browse your Logos library on virtual bookshelves. Find a commentary by its spine, rediscover a book you’d forgotten about, or gather a few titles for your next study.

**[Open Folio in your browser](https://rootisgod.github.io/Folio/)** · [Download the offline ZIP](https://rootisgod.github.io/Folio/Folio.zip) · [Printable quick start (PDF)](output/pdf/Folio-Quick-Start.pdf)

Most readers only need a desktop browser. The website and offline HTML file both start with empty shelves and save your setup in that browser. No installation or account is required.

**[Try the sample library](https://rootisgod.github.io/Folio/#sample)** or choose **Explore sample library** on the welcome screen. Open **Library map**, pick *Romans* and try **Save Smart Shelf**. The example catalogue has illustrative entries and a few sample shelves. Changes disappear when you leave. Choose **Exit sample** to return to your own library or import your XML.

## Quick start

1. **Open [Folio](https://rootisgod.github.io/Folio/).** To use it offline, download the ZIP instead. On Windows, right-click `Folio.zip` and choose **Extract All**. On a Mac, double-click the ZIP. Put the extracted file in a folder you’ll keep and double-click `Folio.html`.
2. **Export your books from Logos.** In the Logos desktop app, open **Library**, clear all filters and select all your books. Choose **⋮ → Print/Export → Spreadsheet (Excel, etc.)** and save the [XML spreadsheet](https://community.logos.com/forums/topic/202863/export-library-to-excel/). If you see a choice of formats, select **XML**. Folio needs a file ending in `.xml`.
3. **Fill your shelves.** Drop the `.xml` file onto Folio and check the book count. Leave **Look up cover images** on to fetch a cover when you open a book’s details, or switch it off to keep book IDs on your computer while browsing. Choose **Open library**. Select a spine to see its details, then open the book in Logos on the web or desktop.

**Seeing skipped rows?** Expand the warning in **Review import** to see the row numbers and reasons. Folio uses the Logos title or an abbreviated title when the main title is blank. If you’re updating your library, check the **removed** count before you confirm. Use **Choose another file** to go back without changing your library.

**Missing timelines or syntax resources?** In Folio 0.4.2 or later, choose **Import library** and select your original, unedited Logos XML again. Folio keeps IDs such as `LXXSESB`, `CSGNT`, `OPENTEXTGRAPH` and timeline IDs in braces. Adding `RES:` or `LLS:` yourself can break desktop links. If you previously rewrote the IDs, save a backup first. Folio treats rewritten IDs and originals as different resources, so check your Study Shelves afterwards.

Already have a `.folio` file? Choose **Restore a backup** on the welcome screen. After importing, you can open **Settings → Explore sample library** in a separate tab.

### Choose your language and check your version

Use the language menu in the top right of the welcome screen, or open **Settings → Interface language** after importing. The choices are English, Deutsch, Español, Français, Português, Italiano, Nederlands, 한국어, 简体中文 and 繁體中文. Each language is listed under its own name so you can always switch back.

English is the default. Your browser remembers your choice, and a full backup carries it to another computer. The sample library lets you try a language until you leave the sample. The website and the offline copy include all translations. Your book titles, Logos metadata, study notes and shelf names stay as written. The Spine Guide keeps the original design reference notes.

**Which version am I running?** Look for the Folio version number below the welcome panel or beside the heading in **Settings**. Compare it with the [latest release](https://github.com/rootisgod/Folio/releases/latest). To update an offline copy, [save a full backup](#keep-your-library-safe) before replacing the HTML file with the one in the [latest ZIP](https://rootisgod.github.io/Folio/Folio.zip).

### Find your way around

The six books stacked on the left are your menu. The current view is gold. Open **Library sections** to see the nine sections and their book counts, or **Browse by** to explore Bible books, topics, themes, book types, series and authors. [**Refresh Spines**](#refresh-spines-for-your-whole-library), **Import library** and **Settings** are at the bottom of the sidebar.

![Folio with the Bindery menu, a bookshelf, three saved Study Shelves and nine library sections](docs/images/folio-overview.png)

## Rediscover your books

Choose **Discover** for up to five shelves per page. The mix changes each day. **Shuffle** brings different shelves and books forward. Open **All discoveries** to search the shelf names and descriptions. Only shelves with matches appear.

- **Forgotten corners** gathers books that the other catalogue discoveries missed. It checks the whole library before you filter.
- **New arrivals** shows books added since the previous import. Your first import sets the starting point. After that, look for the new arrivals link at the top of the overview. Changes to an existing title don’t count. Importing the same book list again clears this shelf.
- **A century apart** puts two titles about the same Bible book side by side. Look for the publication years on the brass label. Click either spine to find its companion.
- **Beyond the commentary** shows what else your commentary authors wrote. Open a book to find a commentary by the same author.
- **Highly rated standalones** finds books outside a series with a Logos community rating of at least four out of five. **More by your favourites** uses your own ratings to suggest other books by those authors.
- **Course materials** keeps each course’s textbook, activities, video and audio together. Small tabs identify the formats. Click a spine to switch between them.

Open a shelf, narrow it with **Filters**, then choose **Add to Study Shelf** to keep the matching books across all pages. Putting books on the **Working Shelf** also brings up related suggestions in Discover.

**Recently updated** uses the last 30 days of updates recorded in the export. **A century to digital** compares publication and electronic publication years. Older Folio libraries may lack these dates. Import your full XML again to include them. The export provides no reading history or purchase dates.

## Find commentaries with the library map

Open **Library sections → Commentaries** for the full list. Folio recognises book types such as *Kommentar*, *Bibelkommentar*, *Commentaire biblique* and *Comentario bíblico*. It keeps the original labels in your filters and book details.

**Missing commentaries after an update?** Reload Folio, then open a known commentary in **All books**. If the book type above its title says *Other*, use **Import library** to select your original full XML again. Older versions could miss translated headings such as *Typ*.

Open **Browse by → Library map**. Each of the 66 Bible books shows how many commentaries Folio can match to it. Darker tiles mark fuller shelves. Select a tile to see the books behind the count.

Folio checks Logos subjects first, then titles. The map recognises English and German Bible book names. For example, *Der Römerbrief* appears under *Romans*. A volume covering several Bible books can appear on several tiles. Whole-Bible works and other commentaries without a specific match stay in **Library sections → Commentaries**.

![Folio’s sample library map, with darker tiles for fuller shelves and hatched tiles for gaps](docs/images/folio-library-map.png)

## Set books aside for a study

Folio groups books into **Library sections** automatically. Use your **Working Shelf** to collect books as you browse. **Study Shelves** are named collections you keep for a theme, sermon or project.

1. Choose **Browse by → Bible books → Romans**. Browse the matching books and the suggestions for wider reading.
2. Move across the spines to preview each title. Drag a book onto **Working Shelf**, or click its spine and choose **Add to Working Shelf**. A red ribbon marks each book you’ve set aside.
3. Open **Working Shelf → Save as Study Shelf**, name it *Romans study* and choose **Create shelf**. Find it under **Study Shelves** on the overview or in the sidebar. You can now clear the Working Shelf without affecting *Romans study*.

To start with a whole theme, choose **New Study Shelf** and pick a theme such as *Prayer & worship* under **Start with**. Folio suggests a name and previews the matching books. You can change the name, add or remove books later, and put a book on several shelves.

### Add several books at once

1. Choose **Select books** and click the spines you want. To pick a whole run of volumes, click the first and Shift-click the last. Click a ticked book again to leave it out.
2. Keep browsing, searching or changing pages. Your selection follows you. **Select page** adds the books shown on the current page. Click the **selected count** to review the list. For more than ten books, use **Find in selection** to locate a title.
3. Choose **Add to shelf**, then pick **Working Shelf**, an existing Study Shelf or **New Study Shelf**. Folio skips duplicates. You can also drag any ticked spine onto a shelf in the sidebar or onto **Working Shelf**.

**Clear** lets you start again. **Escape** exits selection mode. Add your books to a shelf before closing the tab to keep them.

### Keep a shelf up to date

Choose **Save Smart Shelf** after a search, a filter or a selection on the map. For example, choose *Romans* on the map to keep a shelf of Romans commentaries. Check the preview, name your shelf and choose **Create Smart Shelf**. Folio checks the rules against every new import.

You can also choose **New Study Shelf → Smart Shelf** and set your own rules. In a long list of topics or authors, type part of a name to find it. A book must match all the rules. A shelf with no matches can wait for future imports. Open **Edit Smart Shelf** to change the search or filters. Use **Choose books** when you want to add or remove individual books yourself.

Try **Shuffle shelf** for a fresh selection or **Browse by → Series** to see matching volumes together. Search with **Ctrl K** on Windows or **Cmd K** on Mac. Select **On original shelves** to see matches among neighbouring books.

## Keep your library safe

On the website and in the offline HTML file, Folio saves your setup in the browser on this computer. Reopen the same file or website in the same browser. Clearing browser data, moving the file or changing browsers can leave you with empty shelves.

**Switching between the website and the offline copy?** They keep separate libraries. On the website, choose **Download offline ZIP** on the welcome screen or in **Settings**. The ZIP always starts empty. To bring your books and shelves across, save a full backup in the version you use now, then restore it in the other one.

- **Make a backup.** Choose **Settings → Save full backup**. Keep the downloaded `.folio` file somewhere private. It includes your catalogue, new arrivals, tags, ratings, Study Shelves, Smart Shelf rules, Working Shelf, preferences, series choices, saved local spine colours and uploaded spine photos. It isn’t encrypted.
- **Move to another computer.** Open a fresh copy of Folio and choose **Restore a backup**. In an existing library use **Settings → Restore**. Check the date and counts before confirming. **Replace setup** overwrites the current setup. Cancel and back it up first if you want to keep both.
- **Combine shelves.** Choose **Settings → Save shelves only**. In the other library, choose **Settings → Restore**, select the JSON file and choose **Merge backup**. The Working Shelf and manual shelves with matching names gain the missing books. Smart Shelves use the receiving library’s books. If a name clashes with a different rule or a manual shelf, Folio keeps both. Older Folio JSON backups work too.
- **Update the book list.** Export your full Logos library again and choose **Import library** in Folio. Check the changes before replacing the catalogue. A filtered export can remove titles from the shelves. Folio remembers where to put them if they return.

Folio organises your catalogue. Book text and access stay with Logos. Keep your original XML separately. Backups are manual, so save a fresh one before switching computers or updating Folio.

## Personalise your shelves

- **[Dark mode](docs/images/folio-dark-mode.png)** keeps covers and spines in their original colours. Click the moon or sun on the welcome screen or library toolbar to switch modes. Choose **Settings → Appearance → System** to follow your device again. Folio uses System by default and saves your choice in this browser and in full backups.
- **Settings → Quick open** sets whether Shift-click opens a book in Logos desktop or Logos web. The desktop app must be installed to open desktop links. You may need to sign in to Logos web.
- **Settings → Compare layouts** lets you try a bookshelf, a section directory and a reading table. Close the comparison to keep your choice.
- **Spine artwork** in a book’s details lets you change the design for a series or use a photo for one spine. Choose an upright JPG, PNG or WebP up to 8 MB. Your photo takes priority.
- **Spine guide** shows the illustrated designs and their reference volumes, including sets you don’t own. Search by name, initials, book, author or colour. A *cover study* estimates the spine from the jacket. Colours and lettering vary by edition.

### Refresh Spines for your whole library

Use the covers that Logos desktop has already saved on your computer. This works on the website and in the offline HTML file, even with online cover lookup switched off.

1. Import your full library XML into Folio. Quit Logos so its catalogue is up to date.
2. Click **Refresh Spines** at the bottom left of Folio.
3. Find your Logos data folder using the paths below. Open your profile folder, then **LibraryCatalog**. Drag `catalog.db` onto the dialog or click **Choose catalog.db** to select it.

| Computer | Where to look |
| --- | --- |
| [Mac](https://community.logos.com/forums/topic/171277-alfred-mac-integration/) | In Finder, press **Shift + Command + G** and paste `~/Library/Application Support/Logos4/Data/`. |
| [Windows](https://community.logos.com/forums/topic/233843-logos-library-reporter-revived-after-10-years/page/2/) | In File Explorer, enter `%LOCALAPPDATA%\Logos\Data\` in the address bar. |

The profile folder usually has a random-looking name. If you have more than one, choose the profile you exported from. Keep the database private. Folio reads it locally without modifying it, uploading it or looking up covers online.

Folio checks every book, including books outside the current search or shelf. Built-in designs, your series choices, personal photos and current manual adjustments are protected. Folio can read JPEG, PNG and WebP covers up to 8 MB. Expand the results to see which covers were missing or unreadable. Those books keep their previous spines.

**Cancel** keeps completed batches. Choose **Resume** to continue, or select the file again after reopening Folio. For new books, import a fresh full XML export and repeat **Refresh Spines** with the latest catalogue. Folio only draws new or changed covers. The saved colours stay in this browser and travel with a full backup. The original covers and database stay out of the backup.

### Online cover images and spine colours

**Look up cover images** is on by default for new setups. Turn it off when reviewing your XML import or in **Settings**. Folio keeps your saved preference. With it off, you can still choose **Look up cover on Logos** for an individual book.

Each lookup sends the book’s resource ID to Logos. Your XML stays on your computer. Importing, browsing, hovering, selecting books and exploring the sample library make no cover requests. Folio waits briefly before a lookup, remembers recent results and starts at most one new request every two seconds per tab.

**Will a cover still be there next time?**

- **On the website or Folio Server**, supported browsers can keep up to 16 recent Logos covers for seven days. Reopen Folio in the same browser to see those covers and their estimated spine colours again. **Settings → Clear recent covers** removes these previews. Browser storage limits and private browsing can shorten their lifetime.
- **To keep a favourite on the website or in the offline HTML**, open the book and choose **Keep a cover → Choose cover file**. Select a front cover in JPEG, PNG or WebP format up to 8 MB. If you already see the image in Folio, you can first right-click it and choose **Save image as**. Folio keeps a small copy in this browser, even with online lookup off. Use **Saved cover → Remove saved cover** to remove it. The offline HTML needs this file step to remember a front cover.
- Front covers stay on this device and are excluded from backups. Keep the original files. For spine colours that move with your backup, use **Refresh Spines**.

**Use cover colours for unknown spines** is on by default. When a cover loads, Folio samples across it from top to bottom. This keeps the main colour bands and reduces streaks from borders, shadows and printed words. Lettering switches between light and dark to stay readable. Folio keeps built-in book and series designs, your series choices and your spine photos.

To pick a single strip yourself, choose **Adjust colours**. Drag on the cover or use the arrow keys to preview a position. **Reset** previews the automatic estimate again. Choose **Apply colours** to update the shelf, **Cancel** to keep the previous estimate or **Restore illustrated spine** to go back to Folio’s artwork. Adjusting colours uses the same image and makes no extra requests.

To choose book by book, turn the setting off in **Settings** and select **Use cover colours** under a loaded cover. Manual adjustments last until you reload, change libraries or close the tab. Your settings are saved. Colours from **Refresh Spines** take priority over estimates from a front cover.

If you only see **Cover from Logos** under a cover, you’re running an older version. Reload the website or download the latest ZIP. If you use the offline file, save a [full backup](#keep-your-library-safe) before replacing it.

<details>
<summary>Keyboard shortcuts</summary>

| Shortcut | Action |
| --- | --- |
| Ctrl K or Cmd K | Search your library |
| Arrow keys | Move between spines and shelves |
| Home or End | Jump to the first or last spine on a shelf |
| Enter | Inspect the focused book, or toggle it while selecting |
| Ctrl-click, Cmd-click or Space on a spine | Start selecting books or toggle one book |
| Shift-click or Shift-Enter | Select a range in **Select books** mode. Otherwise, open the book in your preferred Logos app |
| Ctrl A or Cmd A while selecting | Add the current page to the selection. **On original shelves** includes only highlighted matches |
| W | Put all selected books on the Working Shelf. When browsing normally, add or remove the focused book |
| S | Choose a shelf for the selected books or a Study Shelf for the focused book |
| Escape | Close a menu or dialog, exit selection mode, dismiss a preview or clear the search |

</details>

## Advanced option for one library on several computers

**[Folio Server setup guide](docs/server.md)** · [Download Folio-Server.zip](https://github.com/rootisgod/Folio/releases/latest/download/Folio-Server.zip)

If you want the same shelves on several devices, you can run **Folio Server** on a private computer you keep switched on. Run it with Node.js 24 or 26 LTS on Windows, macOS or Linux, or use Docker Compose. Only the host needs a runtime. Other devices open your private address in a browser.

Already using Folio? Choose **Settings → Save full backup**, then **Restore a backup** on the server. You can move back to the website or offline HTML the same way. The server keeps one personal setup in SQLite. You can download and restore a `.folio` backup in the browser even when the database is inside Docker.

## Build from source

The download above is ready to use. These instructions are for people changing the app.

With [Node.js 24 or 26 LTS](https://nodejs.org/en/about/previous-releases), run the following commands in the repository folder. In Windows PowerShell you can use `npm.cmd` in place of `npm`.

```sh
npm ci
npm test
npm start
```

Open [the local preview](http://127.0.0.1:4317/). Stop it with Ctrl C. Compare [Bookshelf](http://127.0.0.1:4317/?variant=A), [Section directory](http://127.0.0.1:4317/?variant=B) and [Reading table](http://127.0.0.1:4317/?variant=C) while the preview is running.

| Command | Output |
| --- | --- |
| `npm run check:translations` | Checks every language against the interface text, including placeholders. This also runs on every build. |
| `npm run build` | Checks the [spine designs](prototype/spines/), renders their previews and builds `Folio-blank.html` and `Spine-Guide.html`. |
| `npm run package` | Builds and verifies `output/Folio.zip` containing only the blank app named `Folio.html`. |
| `npm run package:server` | Builds the separate blank `output/Folio-Server.zip` and runnable `output/server/` folder. Run `node output/server/server.js` to test it. |
| `npm run pages` | Builds a blank website and offline ZIP in `output/pages/` without reading a personal XML file. This command stays local. |
| `npm run test:browser` | Tests the offline app, the website and the packaged server with sample books in Edge, Chrome or Chromium. Set `FOLIO_BROWSER` to choose a browser executable. |
| `npm run guide:pdf` | Rebuilds the HTML and prints `output/pdf/Folio-Spine-Guide.pdf` using Edge, Chrome or Chromium. Set `FOLIO_BROWSER` to the executable path if needed. |

**Distribution.** When `libraries/LogosLibrary-2026-12-19.xml` exists, the desktop build also writes a personal `Folio.html` in the project root. This contains the private XML. Keep it and the local preview server private. Share `output/Folio.zip` for offline use. The separate `npm run package:server` build skips the personal export and packages only the blank runtime, launchers and instructions. Publish `Folio-Server.zip` as an additional release asset. Keep `data/`, `.env`, certificates and all personal backups private.

### Keep translations and releases in step

Use `t('Save changes')` for interface text, `t('Saved “{name}”', { name })` for values and `rich(...)` for embedded buttons or emphasis. Mark shared labels with `msg(...)` and translate them when rendering. Keep catalogue values, search terms, saved rules and links independent of the interface language. Use `count` for quantities.

Update every [language file](prototype/locales/) in the same change. The English text is the key. Keep all named placeholders, reordering them as needed. For a new language, register its native name in [languages.js](prototype/languages.js), import its dictionary in [i18n.js](prototype/i18n.js), and test its numbers, plural forms and layout. Run `npm run check:translations`, `npm test` and `npm run test:browser`. Inspect changed screens in a longer language and a non-Latin script.

Set the release number with `npm version <major.minor.patch> --no-git-tag-version` before packaging. The build reads `package.json` once and stamps the website, offline HTML, standalone guide and server with the same version. Check the welcome screen and Settings on the website and in both extracted ZIPs before publishing.

### Host a blank browser copy

Run `npm run pages` and serve just the contents of `output/pages/` over HTTPS. The website needs `index.html`, `folio-covers.js`, `rooms.png`, `shelf.png` and `Folio.zip` together. Their relative links also work under a project path. The build checks that both copies have empty libraries and stops if it finds an unexpected file in the publishing folder.

This project publishes from the root of the [`gh-pages` branch](https://github.com/rootisgod/Folio/tree/gh-pages). To update the site, build from `main`, copy only those five files and the empty `.nojekyll` file to a checkout of `gh-pages`, then commit and push that branch. Pushing `main` alone leaves the live site unchanged. For a new deployment, follow [GitHub’s instructions for publishing from a branch](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

The hosting provider handles page and asset requests. Folio reads XML and backups locally. [GitHub Pages logs visitor IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). For an entirely local copy, extract the offline ZIP and open `Folio.html`.

The catalogue, spine photos and saved local colours use IndexedDB. Study Shelves, the Working Shelf and settings use browser local storage. A full backup is a ZIP archive with a `.folio` extension. The current limits are 256 MB of uncompressed data, including up to 96 MB of metadata.

The build embeds a worker with [SQLite WebAssembly](https://sqlite.org/wasm/doc/trunk/api-oo1.md). It opens the selected file read-only and joins `Records` and `Images` on `RecordId`. The cache holds a Logos resource ID, a SHA-256 fingerprint of the cover bytes and a 1 × 81 colour strip. The worker ignores `ImageUri`. All editions use the same local reader. In server mode, only the resource IDs, colour strips and fingerprints from this operation go to your private server.

### Maintaining the storage options

The same React app handles imports, shelves, artwork, backups and translations everywhere. [Storage selection](prototype/storage.js) happens at build time. The website and offline HTML have no Folio server connection. The server build always uses its SQLite library. See the [storage decision](docs/adr/0001-library-storage.md) for the save and restore rules and how to add a setting.

### Design references and project notes

The [prototype spec](.scratch/visual-library/spec.md) records scope and design references. The [glossary](GLOSSARY.md) defines the language used in this project.

The guide covers the [Best Bible Commentaries series chart](https://www.bestbiblecommentaries.com/commentaries-comparison-chart/) and [whole-Bible chart](https://www.bestbiblecommentaries.com/one-volume-bible-commentary-comparison-chart/), plus additional series and individual works. The [Best Commentaries catalogue](https://bestcommentaries.com/series/), publishers and booksellers provided visual references. Folio draws each spine locally. The guide counts distinct volumes across sources and distinguishes spine photographs, covers and illustrations.

The [Folio Spines skill](skills/folio-spines/SKILL.md) supports adding or refining a design with a photograph. To install it, copy `skills/folio-spines` into [Codex’s user skills directory](https://developers.openai.com/codex/skills/) at `~/.agents/skills/`. Use **Copy request** on a design in the guide and attach the reference in Codex. Folio only copies the text. It never sends the photograph or library to Codex.

> $folio-spines Update this series from the attached shelf photo. Keep the picture private and rebuild the guide.
