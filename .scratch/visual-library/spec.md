# Desktop bookshelf prototype

Can a reader recognise a familiar set at a glance, discover nearby books, and gather useful volumes without losing their place?

Use one full Logos library XML export. Keep the library and personal workspace in the desktop browser. The December 2026 example is a SpreadsheetML workbook with 1,693 unique resources. Preserve resource IDs, custom titles, subjects, tags, languages, book types, series and licence status. A subsequent full export replaces the catalogue by ID. Show changes before replacement and retain saved choices and shelf membership.

Keep namespaced identifiers, bare resource codes and braced timeline GUIDs intact in the catalogue, saved lists, artwork, server and backups. Desktop links remove only a leading `LLS:` and lowercase the remaining identifier, including any braces. Never synthesise a namespace.

Open on a visual library overview. Folio groups books into nine automatic library sections. A reader can name a Study Shelf and choose its contents. Books can appear in several sections and on several shelves. Views include all books, biblical books, topics, themes, book types and series. Filters narrow a view by author, publisher, language and tags. Search the whole library, show matching spines and let the reader locate a match in context.

Render individual spines with distinct series, publisher and edition cues. Keep their appearance consistent across sections and shelves. Moving the pointer or keyboard focus between spines updates one shared title preview immediately. Each button stays under the pointer while its artwork lifts. Prefer natural volume and biblical order. Use local metadata for related books and explain the connection. A reader can inspect a book, open it in Logos desktop or on the web, gather it on the Working Shelf or put it on one or more Study Shelves.

Saved Logos collection imports, tablet layouts, full-text search, cloud accounts and manual rearrangement of automatic sections are outside this prototype.

## Working prototype

The source is in [prototype](../../prototype/) and the [guide](../../README.md) explains how to open either edition. The default starting point pairs a shelf of actual resources with nine illustrated library sections. The directory and reading table are alternative starting points in Settings. The desktop browser reads the XML locally.

Manual Study Shelves can start empty, with a copy of the Working Shelf or with resources about a chosen theme or Bible book. Each stores a selection of resource IDs. A reader can add the results of a search or filter across all pages. Clearing the Working Shelf leaves these selections intact.

Select books keeps a temporary set of resource IDs across pages, searches and views. Let readers pick individual books or a range, review them and add them to the Working Shelf or a new or existing manual Study Shelf. Select page includes the books displayed in the main results, with only the matches included in the original shelf view. Skip duplicates and preserve the source shelf. Cancelling a destination keeps the selection. Clear it after a successful addition, on exit from selection mode or when changing libraries.

Smart Shelves keep the library section, selected group, search and filters as rules. All criteria must match. Recalculate membership against the current library, including after import, restore and changes to the Working Shelf. A rule may match no books yet. Keep rules in both backup formats, alongside a snapshot for older readers. Keep conflicting rules and manual selections separate on merge.

The Library map counts distinct commentary resources assigned to each Bible book by the same subjects and titles used in the Bible books view. Show all 66 books, including gaps. A selected tile opens the matching commentaries. Count one multi-book resource once per covered book and once in the map total.

Offer an optional sample library before importing and in a separate tab from Settings. Use illustrative entries and the bundled spine guide. Changes last only for the sample session. Keep the saved catalogue, workspace and photos separate and disable Logos launch for sample books.

The December export gives a concrete example. Logos lists 50 resources under Tyndale Commentaries, including two companion Bible texts, and a further Exodus commentary under The Tyndale Commentary Series. Both spellings share a design family. The biblical view for Romans identifies 18 resources. The wider reading shelf is a separate suggestion and stays out of the 18-book Study Shelf. Discovery by date includes 155 items starting before 1900, including 15 publication ranges.

## Discover

Show up to five discovery shelves per page. Rotate the starting shelf in each category daily, keep related Working Shelf suggestions first and let the reader shuffle again. Preserve the mix on Back. Keep the searchable list of discoveries in a consistent order and hide empty shelves.

Use the full catalogue to identify authors, topics, series and publication dates before applying the current section, search or filters. For **A century apart**, pair the earliest and latest dated resources assigned to just one Bible book when their starting years differ by at least 100. Keep each pair or course together where space permits. A reader can open a companion from the book details even if a filter hides it. Saving the filtered view includes only its matches.

Compare resource IDs on successive full imports. The first import establishes the baseline. Keep New arrivals until the next import, including across reload and full backup. Show it near the front of Discover when there are matches. Assign Forgotten corners to resources left out of all other catalogue discoveries before filtering.

The December export produces 29 non-empty discoveries covering all 1,693 resources before Working Shelf suggestions. Forgotten corners accounts for 49 of them. These discoveries include 12 century pairs, 163 other works by commentary authors and 39 resources grouped into 11 courses. Personal and community ratings are separate. Electronic publication and last update dates are optional. Never infer acquisition, reading activity or an original composition date from them.

## Spine guide

The shelf, searchable guide and printable A4 reference share the same design data. Retain records for books outside the current export. Match specific series names, aliases and individual works. Respect saved personal choices and per-book photos. Use plum for Tyndale Old Testament volumes and forest green for the New Testament. Keep the patterned IVP edition available in Spine artwork.

For new setups, offer automatic cover lookup when inspecting one Logos book. Respect saved preferences and let the reader switch it off before import. Keep browsing, hover, multiselect and the sample library free of cover requests. Cancel brief visits, space new requests at least two seconds apart and reuse recent successes and failures.

Where supported, remember up to 16 recent covers per browser for seven days. Replay locally without background requests to Logos. Keep a clear action in Settings. In the browser editions, allow a reader to keep or remove a small front-cover preview from a chosen file, even offline. Keep these previews separate from saved spine photographs, shared server data and backups.

When a cover loads, estimate its main colour bands across the jacket as a temporary background for a generic spine. Reduce interference from trim, shadows and lettering. Keep the existing layout and adapt the ink to the light and dark parts of the jacket. Protect recognised books and series, manually chosen designs and photos. Show which spine is in use under the cover.

Enable online estimates by default, respect saved preferences and let readers switch them off independently of cover lookup. Readers can preview a single column, reset to the automatic estimate, apply their choice to one book or cancel. Reuse the loaded cover without another lookup. Keep fetched artwork and online estimates out of backups, artwork records and guide evidence.

**Refresh Spines** works across the current full import, regardless of view, filter, selection or page. Use a reader-selected local Logos `catalog.db` in both the hosted app and the single offline HTML file. Open the database read-only, join Images to Records by RecordId and match the library by ResourceId. Ignore image URLs. Never send a bulk cover request or store the database or cover files.

Skip recognised designs, chosen series bindings, photos and current manual adjustments. Compare the local image bytes with the previous fingerprint before decoding. Generate the same colour bands as for a single cover. Persist just the resource ID, fingerprint and colours for each successful match. Saved colours take precedence over temporary automatic estimates, survive library updates and travel with full backups. Keep previous results when artwork is missing or unreadable.

Report progress and counts for new, changed, unchanged and protected spines, missing covers and unreadable images. Commit batches as the work proceeds. Support cancelling and resuming within the dialog or selecting a fresh file after reopening. Recheck missing and changed artwork and include newly imported books on later runs.

Use at least three different volumes of a series when possible. A single shelf picture can provide several examples. Record what each source shows and distinguish printed spines from front covers. One or two volumes can establish a draft. Count individual works separately. Draw original lettering, motifs and colour blocks. Store the description and source links without distributing reference photos. The [Folio Spines skill](../../skills/folio-spines/SKILL.md) handles new user-supplied examples.

The remaining design question is whether readers recognise their editions and rediscover useful books faster than they do in the Logos Library. This prototype supports comparing the layouts. No reader study has been conducted.

## Reference material

- The Best Bible Commentaries [series chart](https://www.bestbiblecommentaries.com/commentaries-comparison-chart/) and [whole-Bible chart](https://www.bestbiblecommentaries.com/one-volume-bible-commentary-comparison-chart/) define the two comparison lists. The [Best Commentaries catalogue](https://bestcommentaries.com/series/), publishers and booksellers provide further examples.
- The B&H catalogue shows the numbered [New American](https://bhacademic.bhpublishinggroup.com/wp-content/uploads/2021/07/2016-BH-Academic-Catalog-v4.pdf#page=28) and [Holman](https://bhacademic.bhpublishinggroup.com/wp-content/uploads/2021/07/2016-BH-Academic-Catalog-v4.pdf#page=30) spines. The [guide data](../../prototype/spines/) records individual references and the type of evidence used.

- The original [virtual library walkthrough](https://www.youtube.com/watch?v=4b_LpW88YlE) informed the concept of browsing shelves and gathering books for study.
- The illustrated [Tyndale Old Testament sample](https://bookstore.prts.edu/products/genesis-deuteronomy-tyndale-ot-commentaries-5-vol) informed the patterned bindings. The catalogue’s [series order](https://play.google.com/store/books/series?id=7Gi5GwAAABBUcM) and [earlier volume list](https://www.accordancebible.com/article/tyndale-commentaries/) informed the printed-set numbering. The numbers are design cues. Editions can differ.
- The [NIV Application Commentary set](https://koorong.com/product/nivac-nt-niv-application-commentary-new-testament-set_9780310118275) and [older Bible Speaks Today set](https://www.ebay.com/itm/317463669503) informed the colours and layout of the drawn spines. The source photographs are not bundled.
- [Logos resource links](https://community.logos.com/wiki/reading-and-navigating/hyperlinks/) and the [numeric ID example](https://community.logos.com/forums/topic/34568-shortcut-to-a-book-on-desktop/) informed the desktop link format. The [Logos web link example](https://community.logos.com/forums/topic/173124-how-do-i-suppress-the-new-open-url-behavior/) informed the direct web address.
