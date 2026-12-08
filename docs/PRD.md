
=== PAGE 1 ===
Daddy Bailando Streaming Portal: Build PRD
v2
Version 2.0, 3 November 2026. This replaces the earlier Daddy Bailando PRD (v1,
@DRACO). It keeps v1's business rules and adds the page structure, features and menus
of the Carl Bausch Music site (carlmusic.vercel.app), upgraded to a more premium design.
It is written to be given to Cursor and built section by section.
0. How to use this document in Cursor
1. Save this file as /docs/PRD.md in the repository. In every Cursor prompt, name the
section, for example: Read /docs/PRD.md section 7.3 and build FR-SONG-01 to FR-
SONG-16.
2. Every requirement has an ID (FR for feature, DS for design system, NFR for quality).
Build in the order of section 19. Do not add features that are not listed.
3. Words marked Must are required, Should means build if time allows, Later means leave
a hook only.
4. All visible text comes from translation keys (section 14), never typed into components.
5. Where a decision is still open (section 20), build with the stated default so it can be
changed in settings, not in code.
1. What changed from v1 and why
1.1 Taken from the Carl Bausch Music site
Area Observed on carlmusic.vercel.app Where it lives
here
Header Logo, Songs, Subscribe, For singers and radio,
About, Contact, search, language toggle,
Subscribe button
5.1
Hero Headline about every song and every way to
listen or buy, search box with a keyboard
shortcut, three explore tiles, featured release
7.1
Daddy Bailando Streaming Portal: Build PRD v2
Page 1 of 44
=== PAGE 2 ===
1.2 Problems in the reference site, fixed in this portal
Area Observed on carlmusic.vercel.app Where it lives
here
Home sections Latest releases (six cards with style, length,
price), about with photo, broadcast partners
(three cards), singers and radio block, direct fan
support block
7.1
Song page Breadcrumb, cover, catalogue ID, short link,
style, mood, year, length, composer line, preview
player, Listen Buy and Licence panel (master
download, CD, licence link with the song pre-
filled, QR and short link), tabs for Story, Lyrics,
Credits, release date
7.3
Subscribe page Monthly and yearly switch, Free Listener plan,
All-Access Patron plan, feature lists, magic-link
sign-in, cancel anytime, VAT included
7.4
For singers and
radio
Industry portal for licensing and broadcast files 7.5
About Biography, captioned studio gallery, press kit ZIP,
radio credits with visit links
7.6
Contact Frequently asked questions, form with a topic
selector, direct contact, platform links
7.7
Footer Brand text, Explore, Stream and Follow, Radio
Partners, Press Kit, Licensing FAQ, Broadcast
Clearance, Impressum
5.3
Problem found Fix in this PRD
The Songs and For singers and radio pages
show only a loading message until scripts
run, so search engines and slow phones see
nothing
Every public page is rendered on the server
(NFR-01)
Every page has the same title, description
and share card
Unique metadata per page and per song
(section 15)
Daddy Bailando Streaming Portal: Build PRD v2
Page 2 of 44
=== PAGE 3 ===
1.3 Conflicts between sources and the decision taken
Problem found Fix in this PRD
Stock photos used as covers and portraits Real covers only, with a branded fallback
cover (4.6)
Social links point to the general
instagram.com, soundcloud.com and
youtube.com homepages
Real profile links are stored in settings and
checked before launch
Short link shown on the wrong domain Short links are built from the SITE_URL
setting
Navigation and the main heading repeated in
the page code
One header, one H1 per page
Several FAQ answers empty All answers written (7.7)
Subscribe shown twice in the header (link
and button) and a second solid colour block
for the active language
One Subscribe button, language chosen
from a menu (5.1)
Hero issues seen in the owner's screenshot:
wallpaper-style cover, large empty gap above
the headline, featured card cut off, capital-
letter label, shortcut hint wrong on Windows
Fixed in 7.1
Share card type is the small summary type
without an image
Large image card per song
Station website links differ from earlier links
on carlbausch.com
Links are settings and checked before
launch
Topic Source A Source B Decision in this PRD
Who Daddy
Bailando is
v1: artist project
of Carl Bausch
Reference site: a Latin
groove producer and DJ
collective working with
Carl
Follow v1. Carl confirms
the wording; any link to
Carl Bausch Music is
worded after he confirms
Daddy Bailando Streaming Portal: Build PRD v2
Page 3 of 44
=== PAGE 4 ===
1.4 What could not be reviewed
The Songs and For singers and radio pages on the reference site load their content in the
browser only, so their filters, form fields and radio console could not be read. Sections 7.2
and 7.5 are therefore new specifications. The look of the reference was reviewed only
from the hero screenshot the owner supplied.
2. Product, audiences and goals
Promise: every Daddy Bailando song, every way to listen or buy, in one place.
Goals: one place to hear and find every song; direct sales of downloads; account and
playlists; subscription plans later; licensing and broadcast files for singers and radio
stations; ads switched on later; easy admin for Carl; English, German, Spanish and French.
Topic Source A Source B Decision in this PRD
Payments v1: PayPal only Reference: Stripe and
PayPal
PayPal first; payments sit
behind a provider
interface so Stripe can be
added
Languages v1: English,
German, Spanish,
French
Reference: English,
German, Danish
Follow v1; a menu
replaces the three
buttons
Licensing and
radio
v1: later Reference: core feature Licence request form and
station registration in
Phase 1; private station
area in Phase 2
Subscribe at
launch
v1: Phase 3 Reference: live page Page live in Phase 1 as a
plans preview with a
notify-me form;
payments in Phase 3
Prices Not set Sample prices on
reference
Samples are placeholders
(7.3). Carl sets real prices
Audience Wants
Listener Find a song fast, play it, share it, save it
Daddy Bailando Streaming Portal: Build PRD v2
Page 4 of 44
=== PAGE 5 ===
Not goals: income or follower promises; music rights, society registration and distribution
(these stay with Carl).
3. Scope and phases (revised)
Go-live follows v1: private test link, Carl approves, then Laszlo connects
daddybailando.com after the current site is saved.
Audience Wants
Buyer Pay safely, download the file
Singer Backing tracks and demos, a licence for performing
Radio station Broadcast-ready files with ISRC details, a licence, a
simple registration
Subscriber (later) Full streaming, more playlists, early access
Carl Add songs quickly, see sales, approve stations
Phase Delivers
1. Launch Design system, header and mobile menu, home,
songs, song page, persistent player, PayPal shop
and safe downloads, Subscribe plans page with
notify-me, For singers and radio (licence request
and station registration request), About with press
kit, Contact with FAQ, legal pages, short links and
QR, admin page with bulk import, ad slots reserved,
English
2. Accounts and languages Google and email-link sign-in, playlists, order
history, private station area, German, Spanish,
French, collections pages
3. Subscriptions and growth PayPal subscriptions with limits per plan, ads on,
CD orders, newsletter, owner dashboard, latest
YouTube videos
Daddy Bailando Streaming Portal: Build PRD v2
Page 5 of 44
=== PAGE 6 ===
4. Design system
4.1 Principles (DS-01)
1. Premium means restrained: dark, calm, one strong orange element per screen.
2. Covers are the hero. The interface stays quiet so artwork stands out.
3. Typography carries the brand; no decorative effects.
4. Every interactive element has clear default, hover, focus, pressed, disabled and loading
states.
5. Motion explains changes and is never decorative. All of it stops for reduced-motion
settings.
6. Phone first. Every page is designed at 390 px wide first.
4.2 Colour tokens (DS-02)
The orange and the dark base come from v1 and the logo. Exact values are read from the
original logo files before design is final.
:root {
  --bg: #0E0E12;            /* page */
  --surface: #15151B;       /* cards, player bar, menu */
  --raised: #1E1E26;        /* hover, open menus, inputs */
  --line: #2C2C36;          /* borders, dividers */
  --text: #F5F3EF;          /* main text */
  --text-soft: #A9A7B3;     /* secondary text */
  --text-faint: #74727E;    /* large decorative text only */
  --accent: #E8590C;        /* buttons, active song, progress */
  --accent-hover: #FF7A2E;
  --accent-press: #C94A06;
  --accent-tint: rgba(232, 89, 12, 0.14);
  --on-accent: #0E0E12;     /* text on orange */
  --success: #3DBE8B; --warning: #F5B83D; --error: #FF6B6B; --info: #7AA7FF;
  --focus: #FFB27A;         /* 2 px ring, 2 px offset */
  --highlight: inset 0 1px 0 rgba(255,255,255,0.04); /* top edge on raised 
cards */
}
Daddy Bailando Streaming Portal: Build PRD v2
Page 6 of 44
=== PAGE 7 ===
4.3 Typography (DS-03)
Fonts: Outfit for headings, DM Sans for body, both self-hosted and subset (see v1 section
13 for the reason). Fallback: system-ui.
Rule Detail
Accent use One solid orange element per screen section:
primary button, play button, or active marker
Logo gradient Only on the logo, the progress line of the player
and a thin accent line above the home headline.
Never on large areas, never as text
Hero background A single soft radial tint of accent at the top right, 8
percent opacity at most. No glows, no blobs, no
neon outlines
Contrast Orange on bg about 5.4 to 1; dark text on orange
the same; text-soft above 7 to 1; text-faint for large
text only. Checked with a contrast tool in phase 1
Theme Dark only at launch
Style Mobile to desktop
size
Line
height
Weight Notes
Display 40 to 80 px 1.02 600 Home headline only; lowercase
allowed
H1 32 to 52 px 1.1 600 One per page
H2 24 to 34 px 1.2 600 Section titles
H3 18 to 22 px 1.3 600 Card titles
Body
large
18 to 20 px 1.6 400 Intros
Body 16 px 1.6 400 Never below 16 px on mobile
Small 14 px 1.5 400 Meta
Daddy Bailando Streaming Portal: Build PRD v2
Page 7 of 44
=== PAGE 8 ===
Rules: sentence case for all labels (no capital-letter labels); no more than two font
families; line length 45 to 75 characters; use fluid sizes with clamp().
4.4 Spacing, radius, elevation (DS-04)
Spacing on a 4 px base (4, 8, 12, 16, 24, 32, 48, 64, 96). Section spacing 64 px on mobile, 96
px on desktop. Radius: 8 px inputs and chips, 12 px cards, 20 px sheets and dialogs, 999 px
buttons. No drop shadows; depth comes from bg, surface and raised steps plus the 1 px
top highlight.
4.5 Icons (DS-05)
Lucide icons, 1.5 px stroke, 20 px in text rows and 24 px in buttons. Every icon-only button
has a text label for screen readers.
4.6 Images and covers (DS-06)
Square covers, at least 1400 px, served at 320, 640 and 960 px in AVIF and WebP with
width and height set. A song with no cover gets a generated fallback: surface background,
the title in Outfit, and a short orange line. No stock photos anywhere in production.
Portrait and gallery images are real photos with captions and text alternatives.
4.7 Motion (DS-07)
Style Mobile to desktop
size
Line
height
Weight Notes
Numbers 16 px 1.4 500 Tabular figures for prices, times,
years
Token Value Use
fast 150 ms Hover, press
base 250 ms Menus, tabs, cards
slow 450 ms Sheets, content entry
hero 800 ms Home headline only
ease-out cubic-bezier(0.22, 1, 0.36, 1) Entering
Daddy Bailando Streaming Portal: Build PRD v2
Page 8 of 44
=== PAGE 9 ===
Only transform and opacity are animated. No parallax, video backgrounds, cursor effects
or scroll hijacking.
4.8 Component list (DS-08)
Button (primary, secondary, ghost, icon; sizes 40 and 48 px), Input, Select, Checkbox,
Switch, Segmented control, Chip, Tabs, Accordion, Dialog, Bottom sheet, Menu panel,
Toast, Skeleton, Cover, Song card, Song row, Price tag, Badge, Breadcrumb, Search overlay,
Player bar, Player sheet, Waveform, Plan card, Partner card, Form field with error text.
Each is built once in /components/ui and reused.
Token Value Use
ease-in-out cubic-bezier(0.4, 0, 0.2, 1) Moving, resizing
Moment Behaviour
Home load Headline lines rise and fade in (800 ms), then
search and featured card; once per visit
Signature: play ring While a song plays, a thin accent ring around the
play button fills with progress and a three-bar
equaliser replaces the play icon on the active row.
Adapt the equaliser to the logo once supplied
Waveform Draws from the left in 400 ms; played part in
orange; drag to seek
Cards On devices with hover, cover scales to 1.02 and the
play button fades in; on touch the play button is
always visible
Mobile menu Panel slides in from the right in 250 ms; links
stagger 30 ms
Player sheet Mini bar expands to a full-screen sheet in 450 ms;
swipe down closes
Page change 200 ms fade of content only; the player never
reloads
Success Check mark draws in 300 ms after payment or form
send
Daddy Bailando Streaming Portal: Build PRD v2
Page 9 of 44
=== PAGE 10 ===
5. Layout and navigation
5.1 Header (FR-NAV-01 to 08)
5.2 Mobile menu (FR-MENU-01 to 10)
ID Requirement
FR-NAV-01 Fixed header, 64 px on desktop and 56 px on
mobile, background bg at 92 percent with blur, 1 px
line after scrolling
FR-NAV-02 Left: horizontal logo (minimum height 28 px), links
to home
FR-NAV-03 Desktop (1024 px and up): Songs, Subscribe, For
singers and radio, About, Contact in a row. The
active page has an accent underline
FR-NAV-04 Right: search button (opens search overlay, shows
Ctrl K on Windows and Linux, Command K on Mac,
hidden on touch), language menu (current code,
opens list of four), one Subscribe button in solid
orange
FR-NAV-05 Subscribe is not repeated as a link in the desktop
row
FR-NAV-06 Header hides when scrolling down and returns
when scrolling up, never while a menu, sheet or
search is open
FR-NAV-07 Skip-to-content link is the first focusable item
FR-NAV-08 Header respects safe-area insets
ID Requirement
FR-MENU-01 Below 1024 px the header shows logo, search icon
and menu button (48 by 48 px touch area)
Daddy Bailando Streaming Portal: Build PRD v2
Page 10 of 44
=== PAGE 11 ===
5.3 Footer (FR-FOOT-01 to 04)
Four columns on desktop, stacked on mobile: brand text and contact email; Explore
(Songs, Subscribe, For singers and radio, About, Contact); Stream and follow
(SoundCloud, YouTube, Audiomack, Hearthis, Instagram, with real profile links); Radio
partners (logos and names, from settings). Bottom row: copyright, Press kit, Licensing
FAQ, Broadcast clearance, Privacy, Terms, Imprint, Cookie settings.
ID Requirement
FR-MENU-02 Menu opens as a panel from the right, full width up
to 420 px, height 100dvh, surface background,
dimmed page behind
FR-MENU-03 Links in 22 px Outfit, 56 px rows: Songs, Subscribe,
For singers and radio, About, Contact; active page
marked with an accent bar
FR-MENU-04 Below the links: language list, five platform icons,
music contact email
FR-MENU-05 Subscribe appears as a solid orange button at the
bottom of the panel
FR-MENU-06 Closes with the close button, a tap on the dimmed
page, swipe right, Escape, or choosing a link
FR-MENU-07 While open the page behind cannot scroll; focus
moves into the panel and stays inside; focus
returns to the menu button on close
FR-MENU-08 Button has aria-expanded and aria-controls; panel
has a label
FR-MENU-09 Mini player stays visible below the panel dimming,
and is not covered
FR-MENU-10 Opens in 250 ms, links stagger 30 ms, no animation
under reduced motion
Daddy Bailando Streaming Portal: Build PRD v2
Page 11 of 44
=== PAGE 12 ===
5.4 Page shell and responsive rules
Rules (NFR-02): no horizontal scroll from 320 px; touch targets at least 48 by 48 px; form
text at least 16 px; hover effects only where hover exists; safe-area insets on fixed bars;
the page adds bottom padding equal to the mini player height; text scales to 200 percent.
6. Routes
Breakpoint Width Columns Margins
base 360 and up 4 16
sm 480 4 20
md 768 8 32
lg 1024 12 40
xl 1280 12, max content 1200 auto
Path Page Phase Rendering
/ Home 1 Server, cached
/songs Song library 1 Server, first page
rendered
/songs/[slug] Song page 1 Server, cached,
rebuilt on publish
/s/[code] Short link,
redirects to song
1 Redirect
/subscribe Plans 1 (payments
3)
Server
/for-singers-and-radio Licensing and
radio
1 Server
/for-singers-and-radio/register Station
registration
1 Server with form
/about About and press 1 Server
Daddy Bailando Streaming Portal: Build PRD v2
Page 12 of 44
=== PAGE 13 ===
7. Page specifications
7.1 Home (FR-HOME-01 to 14)
Path Page Phase Rendering
/contact Contact and FAQ 1 Server with form
/orders/[token],
/download/[token]
Order and
download
1 Server, no index
/privacy, /terms, /imprint,
/cookies, /licensing-terms
Legal 1 Server
/signin, /account,
/account/playlists,
/account/orders,
/account/downloads
Account 2 Server, signed in
/stations Private station
area
2 Server, approved
stations
/collections/[slug] Collection 2 Server
/admin and below Admin 1 Server, approved
list
/de, /es, /fr prefixes Language
versions
2 Same pages
404, 500 Error pages 1 Server
ID Requirement
FR-HOME-01 Hero fits the first screen on a 1280 by 720 desktop
and shows the headline and search on a 390 by 844
phone without scrolling
FR-HOME-02 Space between header and hero content is at most
64 px; a 48 by 3 px accent line sits directly above
the headline
Daddy Bailando Streaming Portal: Build PRD v2
Page 13 of 44
=== PAGE 14 ===
ID Requirement
FR-HOME-03 Headline (Display): every song, every way to listen
or buy. Below it one line of body large: One home
for all Daddy Bailando music. Listen, buy the files,
or ask about licensing
FR-HOME-04 Search field with placeholder: heard a song? type
the title, style or a line from the lyrics. Typing
opens a result list after 2 characters (title, style,
lyrics); Enter opens the library with the query
FR-HOME-05 Featured release card (desktop right, mobile below
search): real cover, label Featured release in
sentence case, title, style, year, length, large orange
play button, price with a Buy button. All of this is
visible without scrolling on desktop
FR-HOME-06 The featured song is chosen in admin; if none is set,
the newest published song is shown
FR-HOME-07 Three explore tiles: Hear every song (to /songs),
Backing tracks and demos for singers (to the
singers section), Broadcast-ready files for radio
and TV (to the radio section). Each has an icon, a
title, one line and an arrow
FR-HOME-08 Latest releases: six song cards (cover with play,
title, style, length, price) and a View full catalogue
link
FR-HOME-09 Popular songs: six most played in the last 30 days;
the block is hidden until at least 20 songs have
plays
FR-HOME-10 About strip: real portrait or the Daddy Bailando
character (Carl decides), a two-line summary and a
Read the story link
FR-HOME-11 Broadcast partners: partner cards (name, type, one
sentence, Visit station link) from settings
FR-HOME-12 Singers and radio block: heading, three short points
(backing tracks, broadcast-ready files with ISRC,
custom versions) and a button to the section
Daddy Bailando Streaming Portal: Build PRD v2
Page 14 of 44
=== PAGE 15 ===
7.2 Song library (FR-LIB-01 to 14)
ID Requirement
FR-HOME-13 Direct fan support block: own files and plans, with
a See plans button
FR-HOME-14 Home page has a hero image fallback if no featured
song has a cover: the generated fallback cover
ID Requirement
FR-LIB-01 Title Songs with a count of published songs
FR-LIB-02 Search by title, style and lyrics with typo tolerance;
matches highlighted
FR-LIB-03 Filters: style, year, language, mood, available as
(stream, download, CD), collection
FR-LIB-04 Sorting: newest, oldest, title A to Z, most played
FR-LIB-05 Grid and list view switch; the choice is
remembered
FR-LIB-06 Song card and row show cover, title, style, length,
price, play button, add to queue, and buy
FR-LIB-07 On phones, filters open in a bottom sheet; chosen
filters show as removable chips and a Clear all link
FR-LIB-08 All filter, search and sort state lives in the URL, so a
view can be shared
FR-LIB-09 First 24 songs are rendered on the server; Load
more fetches the next 24
FR-LIB-10 A Play all button queues the current result in order;
Shuffle queues it randomly
FR-LIB-11 Empty result: a message, a Clear filters button and
a link to the contact form
FR-LIB-12 Loading uses skeleton cards, not a blank page
Daddy Bailando Streaming Portal: Build PRD v2
Page 15 of 44
=== PAGE 16 ===
7.3 Song page (FR-SONG-01 to 16)
ID Requirement
FR-LIB-13 Search overlay (Ctrl K or Command K): top five
songs and a See all results link
FR-LIB-14 Filtering updates within 150 ms for 500 songs
ID Requirement
FR-SONG-01 Breadcrumb: Home, Songs, song title
FR-SONG-02 Left: large real cover with a play button overlay.
Right: tag row (style, mood, year, length, language),
H1 title, credits line (music and production, lyrics,
others from the song record)
FR-SONG-03 A small label Made with AI as a tool with a link to
the explanation on About
FR-SONG-04 Player block under the title: waveform, current
time, length; guests hear the preview or the full
song as set in 20, with a note saying which
FR-SONG-05 Panel Listen, buy and licence with these rows:
Download master (format choice, price, Buy
button), Order CD (price, shown only when CD
orders are on), Licence this song (opens the
licensing page with the song pre-filled), Platform
links (smart link buttons), Share
FR-SONG-06 Share opens a dialog with copy link, WhatsApp,
Facebook, the short link and a downloadable QR
code. The short link is built from SITE_URL
FR-SONG-07 YouTube video block: a cover-sized placeholder
that loads the video only after a click, using the
privacy-enhanced address
FR-SONG-08 Tabs: Story and concept, Lyrics, Credits and
production. Lyrics tab is hidden if there are none
Daddy Bailando Streaming Portal: Build PRD v2
Page 16 of 44
=== PAGE 17 ===
7.4 Subscribe (FR-SUB-01 to 10)
ID Requirement
FR-SONG-09 Credits tab: table of roles and names, production
type, ISRC, catalogue ID (format DB-001), release
date, and the line All rights reserved followed by
the rights holder
FR-SONG-10 Related songs: six songs of the same style or
collection
FR-SONG-11 On phones a sticky bottom bar above the mini
player shows the price and one Buy button
FR-SONG-12 Unique title, description and share image per song
(cover, 1200 by 630) with a large-image card
FR-SONG-13 JSON-LD for a music recording: name, artist,
length, cover, date, ISRC if present
FR-SONG-14 Unpublished song address shows a not-available
page with search; a removed song redirects to the
library
FR-SONG-15 Upcoming songs show a release date and a notify-
me field instead of Buy
FR-SONG-16 Downloads cost EUR 1.29 per standalone single and
EUR 9.90 per complete album. The sample CD price is
EUR 12.99; CD orders are not switched on
ID Requirement
FR-SUB-01 Page title: Support Daddy Bailando directly, with
one intro line about full streaming, own files and
early access
FR-SUB-02 Monthly and Yearly segmented switch. The yearly
saving is calculated from the two prices in the
plans table, never typed in
FR-SUB-03 Two plan cards: Free listener and All-access. All-
access is marked Recommended and has one solid
orange button
Daddy Bailando Streaming Portal: Build PRD v2
Page 17 of 44
=== PAGE 18 ===
7.5 For singers and radio (FR-IND-01 to 18)
This page is new in this PRD because the reference page could not be read.
ID Requirement
FR-SUB-04 Plan content comes from the plans table: name,
price, features list, limits (playlists, songs per
playlist, full-song play, ad-free, download discount)
FR-SUB-05 Free listener lists: previews, one-off purchases
with expiring download links, licence request
forms, 3 playlists with 50 songs each (Phase 2)
FR-SUB-06 All-access lists: full-length streaming, unlimited
playlists, early listening before public release,
discounts on downloads, no ads. Only features Carl
has allowed (open decision, section 20) are shown
FR-SUB-07 Phase 1: the All-access button opens a notify-me
dialog (email, consent, double opt-in). Phase 3: it
starts a PayPal subscription
FR-SUB-08 Text under the cards: cancel any time, access stays
until the end of the paid period, price includes VAT
as set by Carl, payment through PayPal
FR-SUB-09 Comparison table below the cards and an
accordion with five answers: what is included, how
to cancel, refunds, VAT, how sign-in works
FR-SUB-10 Account page (Phase 3) shows plan, next payment
date, cancel button; failed payments give a
message and a 7 day grace period
ID Requirement
FR-IND-01 H1: For singers and radio stations. Two entry cards
that jump to the sections below: I am a singer, I am
a radio station
Daddy Bailando Streaming Portal: Build PRD v2
Page 18 of 44
=== PAGE 19 ===
ID Requirement
FR-IND-02 Singers section lists what is offered: backing
tracks, demos, instrumentals, custom versions,
performance licences. Each item is a short line,
shown only if Carl has switched it on in settings
FR-IND-03 How it works in three steps: choose a song, send a
request, receive licence and files
FR-IND-04 Licence types table: Broadcast, Live performance,
Custom version, Use in video. Each shows who it is
for, term, territory and price. Default price text:
price on request. Self-serve checkout is Later
FR-IND-05 Licence request form fields: name, email, role
(singer, band, radio, TV, other), organisation,
country, songs (searchable multi-select, pre-filled
from the song parameter in the address), use (live,
recording, broadcast, online video, other), territory,
start date, message, consent checkbox
FR-IND-06 On submit: validate, check spam, store a licence
request (status new), email Carl, send a
confirmation copy to the sender
FR-IND-07 Radio section: broadcast-ready files with ISRC
details, instrumental and clean versions, length and
intro or ending information, and a link to the
licensing terms
FR-IND-08 Station registration page (/for-singers-and-
radio/register) fields: station name, website, type
(FM, DAB+, internet, TV), country, programme
contact name, email, playlist or stream link,
message, consent
FR-IND-09 A registration is stored as pending; Carl approves
or declines it in admin; the station gets an email
either way
FR-IND-10 Phase 1: for approved stations Carl creates an
expiring download link for a chosen set of songs in
admin
Daddy Bailando Streaming Portal: Build PRD v2
Page 19 of 44
=== PAGE 20 ===
7.6 About (FR-ABOUT-01 to 08)
ID Requirement
FR-IND-11 Phase 2: approved stations sign in to /stations with
a broadcast console: song list with ISRC, length,
intro time, ending type, language, explicit flag; WAV
download; instrumental and clean versions; licence
PDF; cue sheet CSV export; play report form
FR-IND-12 Station accounts are separate from listener
accounts and are removed when Carl revokes
access
FR-IND-13 Partner credits: cards for each station (from
settings) with Visit station links
FR-IND-14 A block explains how the music is made with AI as a
tool and who writes the lyrics, linking to About
FR-IND-15 The licensing terms page is written by a lawyer; the
page shows a clearly marked placeholder until then
and the form stays active
FR-IND-16 Every form shows errors beside the field and a
clear success state, and works with the keyboard
FR-IND-17 All licence requests and registrations are listed in
admin with status new, replied, approved, declined,
closed
FR-IND-18 The page is rendered on the server with all text
readable without scripts
ID Requirement
FR-ABOUT-01 Header block: real portrait or the Daddy Bailando
character (Carl decides), H1, one-line role
FR-ABOUT-02 Story: who Daddy Bailando is, that Carl Bausch
directs and produces each song from Germany,
and that lyrics are written by Wayne Kinnersley in
London. Text is edited in admin
Daddy Bailando Streaming Portal: Build PRD v2
Page 20 of 44
=== PAGE 21 ===
7.7 Contact (FR-CONT-01 to 10)
ID Requirement
FR-ABOUT-03 Section How the music is made (anchor ai): plain
explanation of AI as a tool, in Carl's words; wording
checked by a lawyer
FR-ABOUT-04 Gallery: real photos with captions and text
alternatives, grid on desktop, swipe on mobile, full-
screen view
FR-ABOUT-05 Press kit: a Download press kit button that serves a
ZIP (biography, portraits, logo files, song list). The
ZIP is built from admin content and has a version
date
FR-ABOUT-06 Radio credits and partners: cards with name, type,
one sentence and a Visit link
FR-ABOUT-07 A closing block links to Songs and Contact
FR-ABOUT-08 Unique title, description and share image
ID Requirement
FR-CONT-01 H1: Contact and support, with a one-line intro
FR-CONT-02 FAQ accordion with all answers written (see table
below)
FR-CONT-03 Form: name, email, topic (Where to buy or a
download problem, Physical CD ordering, Song
licensing and performance, Radio station, General
feedback), message, consent checkbox
FR-CONT-04 Spam protection: hidden field, Cloudflare Turnstile
and a rate limit
FR-CONT-05 On submit: store, email Carl with reply-to set to the
sender, send a copy to the sender, show a success
message
FR-CONT-06 Direct contact block: name, country, email address
Daddy Bailando Streaming Portal: Build PRD v2
Page 21 of 44
=== PAGE 22 ===
FAQ answers (draft for Carl to approve):
ID Requirement
FR-CONT-07 Platform links block with real profile links
FR-CONT-08 If the visitor arrives from a failed download, the
topic is pre-selected and the order number is
asked for
FR-CONT-09 Errors are shown beside the field; the message is
kept if sending fails
FR-CONT-10 Footer link Licensing FAQ opens the licensing
questions in this accordion
Question Answer
Where can I buy and download songs? Press Buy on any song page and pay with
PayPal. A personal download link arrives by
email and on the page. It works for 7 days
and for up to 5 downloads
Are CDs available? CD orders are planned. Until they open, send
a message with the topic Physical CD
ordering and Carl will reply
How does licensing work for radio stations
and singers?
Send a licence request from the singers and
radio page. Carl replies with terms and files.
Stations can also register for broadcast-
ready files
My download link expired or did not arrive.
What now?
Open the order page from your receipt email
and ask for a new link. Check your spam
folder. If that fails, send a message with your
order number
Is the music made with AI? Yes, AI is used as a tool. Carl directs and
produces each song and the lyrics are
written by Wayne Kinnersley. Read more on
the About page
Daddy Bailando Streaming Portal: Build PRD v2
Page 22 of 44
=== PAGE 23 ===
7.8 Account, sign-in and playlists (Phase 2) (FR-ACC-01 to 10)
7.9 Other pages
ID Requirement
FR-ACC-01 Sign in with email and password, Google (one tap), or
an email link. Sign-up uses an email, password and confirmation;
verify the email with a one-time code. Passwords are handled by
the sign-in service and are not stored on this site. Only name,
email and profile picture are stored in the account.
FR-ACC-02 Account page: profile, orders, purchased downloads,
playlists, delete my account and data
FR-ACC-03 Playlists: create, rename, reorder, delete, play all.
Private by default; sharing links are Later
FR-ACC-04 Add to playlist from every song card, row, song
page and the full-screen player
FR-ACC-05 Limits come from the plans table: free account 3
playlists with 50 songs each, subscriber unlimited
(proposal). Reaching a limit shows a message and a
link to Subscribe
FR-ACC-06 Guests can use the queue but not playlists; trying
to save shows a sign-in sheet
FR-ACC-07 Orders bought as a guest are linked to the account
when the same email signs in
FR-ACC-08 Sign-out and account deletion work in two taps;
deletion removes personal data within 30 days
FR-ACC-09 Sessions last 30 days; admin sessions are shorter
FR-ACC-10 Playlists sync across devices
Page Requirement
Legal pages Privacy, terms of sale, imprint (Impressum), cookie
notice, licensing terms. Text supplied by the lawyer;
all linked in the footer and at checkout
Daddy Bailando Streaming Portal: Build PRD v2
Page 23 of 44
=== PAGE 24 ===
8. Player (FR-PLAY-01 to 18)
Page Requirement
404 and 500 A friendly message, the search box and links to
Songs and Home; no technical text
Short link /s/[code] Redirects with status 302 to the song page and
records a visit with the source (qr, radio, youtube,
other from the address parameter). Unknown code
goes to the library
Notify-me and newsletter (Phase 3) Double opt-in, consent logged, one-click
unsubscribe, language stored
ID Requirement
FR-PLAY-01 One audio instance for the whole site, mounted in
the page shell so music continues across pages
FR-PLAY-02 Mini bar fixed at the bottom: 64 px, cover, title, play
or pause, next, thin progress line in the logo
gradient. On desktop it adds previous, a draggable
progress bar, time, volume and a queue button
FR-PLAY-03 Tapping the mini bar on a phone opens a full-screen
sheet: large cover, waveform, time, previous, play,
next, repeat, shuffle, queue list, add to playlist,
share, buy. Swipe down closes it
FR-PLAY-04 Playback starts only after a tap or click
FR-PLAY-05 Queue: Play next and Add to queue on every song
card and row. Playing a library or playlist queues all
its songs in order
FR-PLAY-06 Guests hear the preview or the full song according
to the setting in section 20. Previews are 30
seconds; the interface says Preview
FR-PLAY-07 A play is counted when 30 seconds have been
heard, or when 80 percent of a preview shorter
than 40 seconds has been heard
Daddy Bailando Streaming Portal: Build PRD v2
Page 24 of 44
=== PAGE 25 ===
ID Requirement
FR-PLAY-08 The waveform comes from a peaks file created at
upload, never decoded in the browser
FR-PLAY-09 Streaming addresses are signed and expire after 10
minutes; the player asks for a new one when
needed
FR-PLAY-10 Media Session: title, artist, cover, play, pause, next,
previous and seek on the lock screen and
headphones
FR-PLAY-11 The last song, position and volume are
remembered for the next visit
FR-PLAY-12 Slow connection: a buffering indicator. A failed
song shows a message and skips to the next after 3
seconds
FR-PLAY-13 Keyboard: space plays or pauses; left and right
arrows seek 5 seconds; M mutes. All buttons have
text labels for screen readers
FR-PLAY-14 Two tabs: the newer tab pauses the older one
FR-PLAY-15 An ad slot exists in the player for a 15 second audio
or sponsor message between songs. It is off by
default and never plays for subscribers (Phase 3)
FR-PLAY-16 The active song is marked in every list with the
equaliser icon and orange title
FR-PLAY-17 Events sent to analytics: play started, 30 seconds
reached, song finished, queue add
FR-PLAY-18 Technology: Howler.js for playback, wavesurfer.js
for the waveform
Daddy Bailando Streaming Portal: Build PRD v2
Page 25 of 44
=== PAGE 26 ===
9. Shop, payments and downloads (FR-SHOP-01 to 21)
ID Requirement
FR-SHOP-01 Buy from a song page, card, row, the player sheet,
the featured card or a collection. Sign-in is required
for every purchase
FR-SHOP-02 One checkout can include up to 50 distinct standalone
songs. The listener can choose formats per song. Album
pages offer the complete album only, not individual tracks.
Checkout shows one combined total, the account email and
a required checkbox confirming the terms and digital
download rules. Wording is supplied by the lawyer
FR-SHOP-03 The server sets prices at EUR 1.29 per standalone
single and EUR 9.90 per complete album; it never trusts
a price from the browser
FR-SHOP-04 Stripe or PayPal opens; the visitor pays with the
selected provider. No card data touches the portal
FR-SHOP-05 After approval the server captures the payment
and saves the order only if the capture is complete.
Purchased singles appear under Downloads; a purchased
album appears once with a download link for every track
FR-SHOP-06 A webhook endpoint verifies PayPal's signature
and handles PAYMENT.CAPTURE.COMPLETED,
PAYMENT.CAPTURE.DENIED,
PAYMENT.CAPTURE.REFUNDED and
CUSTOMER.DISPUTE.CREATED. Handling is safe to
repeat: the same event never creates two orders
FR-SHOP-07 Order states: created, paid, failed, refunded,
disputed. A refund or dispute cancels the
download link and flags the order in admin
FR-SHOP-08 The visitor sees the order page and receives an
email with the receipt and the link within one
minute
FR-SHOP-09 Download link: personal, expires after 7 days,
limited to 5 downloads (proposals). The original file
is served from private storage through a signed
address. A signing failure does not consume an attempt
Daddy Bailando Streaming Portal: Build PRD v2
Page 26 of 44
=== PAGE 27 ===
ID Requirement
FR-SHOP-10 Order page: shows the order, remaining downloads
and a Get a new link button that emails a fresh link
to the purchase address
FR-SHOP-11 Admin can resend, extend or cancel a link and mark
an order refunded
FR-SHOP-12 Receipt contains seller details, price, VAT lines as
Carl and his tax adviser decide, order number and
date
FR-SHOP-13 Order list export as CSV for the accountant
FR-SHOP-14 Payment code sits behind a provider interface with
four functions: createOrder, captureOrder,
verifyWebhook, refund. A second provider can be
added without changing pages
FR-SHOP-15 Files delivered: the format set per song (M4A, MP3,
WAV or several). File metadata carries title, artist,
ISRC and the cover
FR-SHOP-16 Prices are in euros in every language; the provider
handles the visitor's currency
FR-SHOP-17 Failed or cancelled payment returns the visitor to
the song page with a clear message and no order
FR-SHOP-18 Sandbox keys are used on staging, live keys only in
production, kept in environment variables
FR-SHOP-19 CD orders (Phase 3) use the same checkout with a
shipping address form, stock count, shipping
countries and price, and a tracking email
FR-SHOP-20 Subscriptions (Phase 3) use PayPal Subscriptions
with the plan limits from the plans table; a failed
payment gives a 7 day grace period
FR-SHOP-21 The server rejects individual track purchases for
album members. A paid album order grants expiring
signed downloads and full-stream access for every track;
single purchases grant access to that single. Subscribers
retain their existing full-stream access
Daddy Bailando Streaming Portal: Build PRD v2
Page 27 of 44
=== PAGE 28 ===
10. Data model
PostgreSQL with Drizzle ORM. All tables have id (uuid), created_at and updated_at.
Money is stored in cents with a currency code.
Table Fields Notes
songs slug, catalogue_id (DB-001), title,
status (draft, scheduled,
published), release_at, style,
mood, language, length_seconds,
story, lyrics, production_type, isrc,
explicit, intro_seconds,
ending_type (fade, cold),
cover_key, original_key,
stream_key, preview_key,
peaks_key, price_cents, formats
(list), cd_price_cents, featured
(bool), rights_confirmed (bool),
rights_document_key,
search_vector
Only published songs are
public. rights_confirmed
must be true before
publishing;
rights_document_key stores
the signed agreement or
split sheet
song_credits song_id, role, name, position Music and production, lyrics,
others
platform_links song_id, platform, url YouTube, Spotify, Apple
Music, Amazon Music,
SoundCloud, Audiomack
collections,
collection_songs
title, slug, cover_key, description,
song_id, position
Albums and themes
short_links song_id, code, visits One per song; code is unique
orders email, status, provider,
provider_order_id,
provider_capture_id,
amount_cents, currency,
vat_cents, account_id (optional),
locale
Unique on
provider_capture_id
order_items order_id, song_id, format,
price_cents
Daddy Bailando Streaming Portal: Build PRD v2
Page 28 of 44
=== PAGE 29 ===
Table Fields Notes
download_tokens order_id, song_id, format,
token_hash, expires_at,
downloads_left, revoked
Only the hash of the token is
stored
accounts email, name, avatar_url, locale, role
(listener, admin)
Phase 2
playlists,
playlist_items
account_id, title, position, song_id Phase 2
plans key, name, price_month_cents,
price_year_cents, playlist_limit,
playlist_song_limit, full_play,
ad_free,
download_discount_percent,
features (list)
All limits live here
subscriptions account_id, plan_id,
provider_subscription_id, status,
period_end, cancel_at
Phase 3
licence_requests name, email, role, organisation,
country, song_ids, use, territory,
start_date, message, status
Section 7.5
stations,
station_registrations
name, website, type, country,
contact_name, email, playlist_url,
status, approved_at, account_id
Phase 1 registrations; Phase
2 accounts
station_downloads station_id, song_ids, token_hash,
expires_at
Admin-created links
contact_messages name, email, topic, message,
order_number, status
notify_signups email, purpose (plans, release,
newsletter), confirmed_at, locale
Double opt-in
play_events song_id, session_id (anonymous),
seconds, source, created_at
No personal data
partners name, type, description, url,
logo_key, position
Radio and credit partners
Daddy Bailando Streaming Portal: Build PRD v2
Page 29 of 44
=== PAGE 30 ===
Search: a Postgres full-text index with a trigram index on title and style gives typo-
tolerant search over title, style and lyrics.
11. Admin (FR-ADM-01 to 16)
Private area at /admin, not linked from the public site. Sign-in with an approved Google
account and two-step verification. Roles: Carl (everything), David (songs, imports, page
texts, no payments), Laszlo (settings, domain, backups).
Table Fields Notes
settings key, value Social links, payment flags,
preview or full play, ad slots
on or off, download expiry
and limit, SITE_URL
pages key, locale, title, body About and home texts per
language
audit_log actor, action, target, details,
created_at
Every admin change
ID Requirement
FR-ADM-01 Songs list with search, filters (status, style) and
bulk actions (publish, unpublish, feature)
FR-ADM-02 Add or edit song: drag in audio and cover directly
to storage with signed upload addresses. The title,
length and cover are read from the files where
possible. Target under 3 minutes per song
FR-ADM-03 Audio processing runs as a background job outside
the website's serverless functions (a small worker
with ffmpeg). It creates: a 30 second preview with
fade, a streaming copy, the waveform peaks file,
the length, and normalised loudness values. The
admin shows job status and any error
FR-ADM-04 Publishing is blocked until required fields are filled
and Rights confirmed is ticked with the agreement
attached
Daddy Bailando Streaming Portal: Build PRD v2
Page 30 of 44
=== PAGE 31 ===
ID Requirement
FR-ADM-05 Scheduled publishing with a release date and time
FR-ADM-06 Bulk import: upload a folder of audio and covers
plus a spreadsheet. Columns: file_name, title, style,
mood, language, release_date, lyrics, music_credit,
lyrics_credit, isrc, price, formats. Files and covers
match by file name. Rows become drafts with a
report of errors
FR-ADM-07 Collections: create, order songs, set cover
FR-ADM-08 Orders: list, filter, view, resend or extend or cancel
a link, mark refunded, export CSV; disputed orders
flagged
FR-ADM-09 Licence requests and station registrations: list,
change status, reply by email from a template,
approve a station, create an expiring download set
FR-ADM-10 Contact messages and notify-me list with export
FR-ADM-11 Page texts per language: home, About, FAQ, plan
descriptions
FR-ADM-12 Settings: social links, partners, preview or full play,
price defaults, download expiry and limit, ad slots
on or off
FR-ADM-13 Plans and limits (Phase 2 and 3)
FR-ADM-14 Dashboard (Phase 3): sales, plays, top songs, sign-
ups, enquiries
FR-ADM-15 Activity log visible to Carl and Laszlo
FR-ADM-16 Press kit builder: choose files, build the ZIP, set
version date
Daddy Bailando Streaming Portal: Build PRD v2
Page 31 of 44
=== PAGE 32 ===
12. Server routes and background jobs
Route or job Purpose Access
GET /api/search Typeahead for songs by title,
style, lyrics
Public, rate
limited
GET /api/songs Library list with filters and
cursor paging
Public
POST /api/play-event Record a play (anonymous) Public, rate
limited
GET /api/stream/[songId] Returns a signed streaming
address (10 minutes)
Public, preview or
full as set
POST /api/checkout/create Create PayPal order from
database price
Public
POST /api/checkout/capture Capture payment and create
order
Public
POST /api/webhooks/paypal Verified PayPal events PayPal only
GET /download/[token] Validate token and stream the
file
Token
POST /api/orders/new-link Email a fresh link to the
purchase address
Public, rate
limited
POST /api/licence-request,
/api/station-register, /api/contact,
/api/notify
Forms with validation, spam
check, email
Public, rate
limited
GET /s/[code] Short link redirect and visit
count
Public
/api/admin/** Admin actions Admin only
Job: process-audio Preview, streaming copy, peaks,
length, loudness
Worker
Job: send-email Receipts, links, replies, double
opt-in
Queue
Daddy Bailando Streaming Portal: Build PRD v2
Page 32 of 44
=== PAGE 33 ===
13. Technology, repository and environment
Route or job Purpose Access
Job: cleanup Remove expired tokens, old
unconfirmed sign-ups, deleted
accounts
Daily
Part Tool
Framework Next.js (App Router), React, TypeScript in strict
mode
Styling Tailwind CSS with the tokens of section 4, Radix UI
primitives for menus, dialogs, tabs, accordion
Animation Motion library; CSS for small effects
Database and ORM PostgreSQL (serverless host such as Neon) with
Drizzle
Storage Cloudflare R2: private originals, streaming copies,
previews, covers, press kit
Auth Auth.js with Google and email link
Payments PayPal Orders API now; PayPal Subscriptions in
Phase 3
Email Resend with React Email templates
Forms Zod schemas shared by browser and server;
Cloudflare Turnstile
Rate limiting Upstash Redis or similar
Player Howler.js and wavesurfer.js
i18n next-intl
Analytics and errors Plausible and Sentry
Worker Small Node service with ffmpeg (for example on
Fly.io, Railway or Render)
Daddy Bailando Streaming Portal: Build PRD v2
Page 33 of 44
=== PAGE 34 ===
/app                 routes (public, admin, api)
/components/ui       design-system components (section 4.8)
/components/player   player bar, sheet, waveform
/components/shop     checkout dialog, order and download views
/lib/db              schema, queries
/lib/payments        provider interface and PayPal adapter
/lib/storage         signed URLs, uploads
/lib/email           templates and sender
/lib/search          query builders
/messages            en.json, de.json, es.json, fr.json
/worker              audio processing service
/docs                PRD.md and decisions
Environment variables (names only, values in Vercel and the worker, never in code):
SITE_URL, DATABASE_URL, AUTH_SECRET, GOOGLE_CLIENT_ID,
GOOGLE_CLIENT_SECRET, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
R2_SECRET_ACCESS_KEY, R2_BUCKET_PRIVATE, R2_BUCKET_PUBLIC,
PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID, PAYPAL_ENV,
RESEND_API_KEY, MAIL_FROM, MAIL_TO_CARL, TURNSTILE_SITE_KEY,
TURNSTILE_SECRET_KEY, UPSTASH_REDIS_URL, UPSTASH_REDIS_TOKEN,
SENTRY_DSN, PLAUSIBLE_DOMAIN, ADMIN_ALLOWED_EMAILS.
14. Languages (FR-I18N-01 to 08)
Part Tool
Hosting Vercel for the site; Cloudflare for DNS and storage
Quality ESLint, Prettier, Vitest for logic, Playwright for end-
to-end, Lighthouse in CI, GitHub Actions
ID Requirement
FR-I18N-01 English default at /, German /de, Spanish /es,
French /fr (Phase 2). The code supports all four
from the start
Daddy Bailando Streaming Portal: Build PRD v2
Page 34 of 44
=== PAGE 35 ===
15. SEO, analytics, legal and security
ID Requirement
FR-I18N-02 All interface text lives in /messages/[locale].json
with grouped keys such as nav.songs and song.buy.
Missing keys fall back to English and are reported
in the build
FR-I18N-03 Language menu in the header, mobile menu and
footer; the browser language is suggested, never
forced; the choice is remembered
FR-I18N-04 Every page has alternate-language tags and a
sitemap entry per language
FR-I18N-05 Song titles, lyrics and credits stay in their original
language; story, About and plan texts are
translated per locale in admin
FR-I18N-06 Layouts are tested with the longest language
(German or French)
FR-I18N-07 A glossary (song, download, playlist, plan, licence)
is agreed before translation; Carl checks German;
Spanish and French are reviewed by a native
speaker; AI may draft
FR-I18N-08 Legal pages are written for Germany; translations
are for information and the lawyer confirms which
version binds
Area Requirement
Metadata Unique title, description, canonical address and
share image per page and per song. Large image
card. Locale tags per language
Structured data Music recording on song pages, organisation on
home, breadcrumb on song and library pages
Daddy Bailando Streaming Portal: Build PRD v2
Page 35 of 44
=== PAGE 36 ===
Area Requirement
Sitemaps and redirects Sitemap per language, robots rules, redirects from
every address on the current daddybailando.com
so no link breaks
Analytics Plausible, no cookies. Events: play started, 30
seconds reached, song finished, search used, filter
used, song viewed, buy pressed, checkout started,
purchase completed, licence request sent, station
registration sent, notify-me sent, share used, short
link opened, QR scan, platform link clicked,
language changed, menu opened
Cookies and consent Cookie notice and a consent banner that blocks
any ad or Google Analytics script until accepted
Legal Imprint, privacy policy naming every service that
handles data, terms of sale, withdrawal and refund
rules for digital goods, licensing terms, AI
statement. All checked by a lawyer before launch
Security HTTPS and HSTS, strict content security policy,
signed and expiring file links, webhook signature
checks, server-side prices, rate limits on all forms
and the stream route, admin approved list with
two-step verification, no card data stored,
dependency updates monthly
Data protection Visitor data deleted on request within 30 days;
retention periods stated in the privacy policy;
processor agreements with payment, email,
hosting and storage providers
Ads and Google features Unchanged from v1 sections 12 and 13: ad slots off
by default and labelled Advertisement, no ads on
checkout, download, account and legal pages; self-
hosted fonts; click-to-load YouTube; Plausible by
default
Daddy Bailando Streaming Portal: Build PRD v2
Page 36 of 44
=== PAGE 37 ===
16. Quality targets (NFR)
17. Cursor project rules
Save as .cursorrules (or the current Cursor rules file) at the repository root:
ID Requirement
NFR-01 Every public page returns its full content as server-
rendered HTML; no page may show only a loading
message without scripts
NFR-02 Responsive rules of section 5.4 pass at 320, 390,
768, 1024 and 1440 px
NFR-03 Largest content paint under 2.5 s on a mid-range
phone on 4G; layout shift under 0.1; interaction
delay under 200 ms; first-load JavaScript under 170
KB compressed; player code loads on first play
NFR-04 Lighthouse mobile scores of 90 or more for
performance, accessibility, best practice and
search
NFR-05 WCAG 2.2 level AA: keyboard use everywhere,
visible focus, labels, text alternatives, reduced
motion, 200 percent text size
NFR-06 Current and previous major versions of Chrome,
Safari, Firefox and Edge; iOS 16 and Android 10 or
newer
NFR-07 Daily database backups; audio kept in two places;
backup status visible to Carl and Laszlo
NFR-08 End-to-end tests for: browsing and search, play
and queue, mobile menu, purchase in PayPal
sandbox with download, expired link and new link,
licence request, station registration, contact,
language change
Daddy Bailando Streaming Portal: Build PRD v2
Page 37 of 44
=== PAGE 38 ===
Read /docs/PRD.md before any task and name the requirement IDs you implement.
Use TypeScript strict mode. No any.
Use only the design tokens in PRD section 4.2; never hard-code colours, sizes 
or durations.
Build components once in /components/ui and reuse them.
No visible text in components; use next-intl keys and add them to all locale 
files.
Public pages are server-rendered; use client components only for the player, 
menus, forms and filters.
Never trust prices, user ids or file paths from the browser.
Do not store secrets, card data or original audio addresses in code or the 
browser.
Every interactive element needs hover, focus, pressed, disabled and loading 
states.
Respect prefers-reduced-motion. Animate only transform and opacity.
Add or update a Playwright test for each feature and keep Lighthouse scores 
above the targets in section 16.
Do not add features that are not in the PRD; list questions instead.
18. Sample data for development
Six placeholder songs with generated fallback covers so the interface can be built before
real files arrive: Sample Song 1 (Reggae, 3:20), Sample Song 2 (Latin Pop, 4:05), Sample
Song 3 (Disco, 3:12), Sample Song 4 (Tropical Pop, 3:48), Sample Song 5 (Reggae, 3:30),
Sample Song 6 (Latin, 4:30). Prices 1.49 euros except Sample Song 4 at 1.99 euros. Replace
with Carl's first group of about 20 songs before launch.
19. Build order for Cursor
Step Build Done when
M0 Repository, tooling, tokens, fonts, base
components (4.8), CI
Component page shows every
component in every state; Lighthouse
CI runs
M1 Page shell: header, mobile menu, footer,
language scaffolding, page transitions
FR-NAV and FR-MENU pass at all
breakpoints; keyboard test passes
Daddy Bailando Streaming Portal: Build PRD v2
Page 38 of 44
=== PAGE 39 ===
20. Open decisions and risks
Step Build Done when
M2 Database, storage, admin sign-in, song
admin, audio worker, bulk import
A song uploaded in admin shows
preview, streaming copy and peaks;
import report works
M3 Player bar, sheet, queue, media session FR-PLAY pass; music continues across
pages
M4 Library, search, overlay FR-LIB pass with 500 sample songs
M5 Song page, share dialog, short links FR-SONG pass; metadata and
structured data validate
M6 Home page FR-HOME pass on 1280 by 720 and 390
by 844
M7 Shop: PayPal sandbox, webhook, orders,
downloads, emails
FR-SHOP pass including refund and
dispute tests
M8 Subscribe preview, For singers and
radio with both forms, About, Contact
with FAQ, press kit
FR-SUB, FR-IND (Phase 1 items), FR-
ABOUT, FR-CONT pass
M9 Legal pages, SEO, sitemap, redirects,
analytics events, cookie notice
NFR-01 to NFR-05 pass on staging
M10 QA on real devices, content load,
private test link for Carl
Carl approves; launch checklist done
Phase
2
Accounts, playlists, station area, three
languages, collections
FR-ACC, FR-IND-11, FR-I18N pass
Phase
3
PayPal subscriptions, ads, CD orders,
newsletter, dashboard
FR-SUB-07 and FR-SUB-10, FR-SHOP-19
and 20, FR-ADM-14 pass
Decision Default used in the build Owner
Full songs or previews for guests Previews of 30 seconds Carl with rights
adviser
Daddy Bailando Streaming Portal: Build PRD v2
Page 39 of 44
=== PAGE 40 ===
Decision Default used in the build Owner
Playlist limits Free 3 playlists of 50 songs,
subscriber unlimited
Carl
Download prices and formats Sample prices; M4A and MP3 Carl
Photo, character, or no person Character on home and About Carl
Analytics Plausible Carl
PayPal account and VAT handling Separate PayPal account; prices
shown including VAT
Carl and tax
adviser
Plan names, prices and features All-access at a price Carl sets Carl
Ad service Own sponsors, no outside service Carl and Laszlo
Relationship wording between
Daddy Bailando and Carl Bausch
Music
No cross-link text until confirmed Carl
Licence types and prices Price on request Carl and rights
adviser
Which stations are listed as
partners
Radio Femern FM and Radio
Dexter pending confirmation
Carl
Which songs go first First 20 chosen by Carl Carl
Risk Mitigation
Audio processing does not suit serverless
functions
Separate worker and direct uploads to
storage (FR-ADM-02 and 03)
Rights unclear for a song or for AI-assisted
work
Publishing blocked until the rights
document is attached; written agreement
with the lyricist stored per song
Streaming copies copied by visitors Short-lived signed addresses, rate limits,
previews for guests
Chargebacks and disputes Webhook flags, admin queue, receipts with
full details
Daddy Bailando Streaming Portal: Build PRD v2
Page 40 of 44
=== PAGE 41 ===
21. Brand voice and facts from the channel pages
Source: screenshots of the Daddy Bailando YouTube channel description and the
Instagram profile, supplied on 3 November 2026. They are Carl's own public texts and
have not been checked online by me.
Risk Mitigation
Content arrives late Launch with ready songs; add the rest
through bulk import
Scope growth New ideas go into the next phase and are
agreed before they start
Handover of daddybailando.com Current site saved first; redirects listed;
DNS changed by Laszlo with David
Fact Source Use in the portal
Tagline: Music changes its tools, not its
soul
YouTube Option for the About headline, a
second hero line and share text
The message: today's AI-assisted tools
are compared with the 1970s
synthesizer revolution (Giorgio
Moroder is named). Carl calls this an
evolution of the production process
and says the tool does not decide what
music is
YouTube Basis for the section How the music
is made (FR-ABOUT-03). Carl
approves the final wording
Carl writes in the first person that he
writes songs and develops ideas,
melodies, lyrics and sounds
YouTube Conflicts with the earlier credit for
lyrics (see decision 1 below)
Support link: paypal.me/carlbausch YouTube Possible Support button; also bears
on the PayPal account decision
Styles: reggae, Latin, disco and tropical
pop, described as feel-good music with
sunny rhythms and catchy melodies
Instagram Style filter list, sample data, About
text and the meta description
Daddy Bailando Streaming Portal: Build PRD v2
Page 41 of 44
=== PAGE 42 ===
Draft meta description (Carl approves): Daddy Bailando makes feel-good music with
sunny rhythms and catchy melodies: reggae, Latin, disco and tropical pop. Listen, buy the
files, or ask about licensing.
Decisions needed
1. Lyrics credit. The earlier PRD says the lyrics are written by Wayne Kinnersley in
London. The YouTube text reads as if Carl writes the lyrics. Carl confirms who wrote
the lyrics of each song. Credits are stored per song (song_credits), so they can differ
by song, and the About text must not state one answer until this is confirmed.
2. PayPal account. The account named publicly is paypal.me/carlbausch. The earlier PRD
asked whether a separate PayPal account is used for the music. Carl confirms which
account receives sales and any support payments, and the tax adviser confirms how
they are recorded.
3. Support button. Proposed, off by default: FR-SUPPORT-01, a Support Daddy Bailando
link in the footer and on About, taken from the setting support_url. It opens the PayPal
link in a new tab. A proper tip checkout with receipts is Later.
New settings keys: support_url, instagram_url (daddy_bailando), youtube_url, tagline.
22. Platform and social links
Checked on 3 November 2026 through web search and page fetches. Links marked not
opened were taken from a public listing or from Carl's screenshots and have not been
opened by me.
Fact Source Use in the portal
Instagram handle: daddy_bailando (6
followers, 11 following at the time of the
screenshot)
Instagram Footer and settings link. The Carl
Bausch Music site links to a different
spelling (daddybailando), which
must not be copied
Platform Link How it was found
Spotify
artist
https://open.spotify.com/artist/1eqGGrKavqH6Xfu
RDyZliW
Artist tag on a Daddy
Bailando single page on
Spotify (page opened)
Daddy Bailando Streaming Portal: Build PRD v2
Page 42 of 44
=== PAGE 43 ===
Not found for Daddy Bailando: TikTok, Facebook, SoundCloud, Audiomack, Hearthis,
Amazon Music and Deezer. The SoundCloud profile found
(soundcloud.com/carlbauschmusic) belongs to Carl Bausch Music, not Daddy Bailando,
although it carries some of the same songs. Carl supplies any missing links; all links are
stored in settings and shown in the footer and on song pages only when they exist.
What the listings show
The Spotify page for a Daddy Bailando single carries the copyright and phonographic
lines of Carl Bausch Music. This supports the earlier PRD (Daddy Bailando as Carl's
artist project) and does not support the Carl Bausch Music site's wording of Daddy
Bailando as a separate DJ collective, which should be corrected there.
Apple Music and Shazam list many releases in 2026: albums such as 16 große Hits,
Tequila and Sunshine, Mexico, Daddy Bailando's 15 Ballermann Partyhits and Holi Jollies
Holiday (Summer Collection), and a long run of singles. The most identified song on
Shazam is Ding Ding Dong This Is My Song.
Release titles carry a version label in brackets, for example Edit, Edition, Mix, Extended
Version, Discofox Edition. The same song appears in several versions.
Platform Link How it was found
Apple
Music
artist
https://music.apple.com/us/artist/daddy-
bailando/1873829345
Listed on the artist's
Shazam page (page
opened)
Shazam
artist
https://www.shazam.com/artist/daddy-
bailando/1873829345
Opened
YouTube https://www.youtube.com/@DaddyBailando/ Listed on
carlbausch.com as the
Daddy Bailando
channel; not opened
here
Instagram https://www.instagram.com/daddy_bailando/ Built from the handle in
Carl's screenshot; not
opened
PayPal
support
https://paypal.me/carlbausch From the YouTube
description in Carl's
screenshot
Daddy Bailando Streaming Portal: Build PRD v2
Page 43 of 44
=== PAGE 44 ===
Shazam also lists a separate artist called Carl Bausch Project. Carl confirms whether it
is his, so that the platform links and the artist name are consistent.
Requirements added from this
Real titles seen on the listings (for seed data once Carl approves): Ding Ding Dong This
Is My Song, Hulu Pulu (Smile and Dance Edition), Mama Loves Mambo, Hello Sunshine
(Tropical Edit), Calypso Lady (Sunny Beach Edition), Basta Basta Bambina (Bella Bambina
Edit), The Beat Goes On (Party Edition), Adios Fernando Goodbye (Tropical Trumpet
Farewell Edit), Hold Me in Your Arms (Roots and Afro Edit).
ID Requirement
FR-SONG-17 A song can have versions (original, edit, extended,
discofox and so on). The songs table gets
version_label and parent_song_id. The song page
shows a version switcher; the library shows one
card per song with a version count, and a filter to
show all versions
FR-SONG-18 Platform buttons on song pages use the per-song
links when present and the artist links from
settings otherwise, so every song has at least a
Listen elsewhere link
FR-ADM-17 Bulk import accepts version_label and a parent
title column, and groups versions of the same song
automatically
FR-FOOT-05 Footer social links appear only for platforms that
have a link in settings; at launch these are Spotify,
Apple Music, YouTube and Instagram
Daddy Bailando Streaming Portal: Build PRD v2
Page 44 of 44