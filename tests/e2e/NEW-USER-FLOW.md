# New-user test flow

A brand-new account tries every feature once. `tests/e2e/new-user.spec.ts` runs most of it
automatically (`npm run test:e2e`, test project only). This list is the same walk for a person,
plus the parts a browser test cannot do. Use made-up data only.

Do it at phone (375 px), tablet (768 px) and desktop (1280 px), once in light and once in dark.

## Before you start
- [ ] Test project has every migration (`supabase.exe db push --db-url <from .env.test.local>`).
- [ ] A new user: `npm run user:create` (made-up email). A second made-up user for sharing.

## 1. First login
- [ ] Dashboard has no boards: the Boards panel shows one **New board** tile, the sidebar says
      "No boards yet.". Recent activity says "No changes yet.".
- [ ] The version line (`kanbanOS v0.2.0 · dev`) sits under the account menu and at the bottom of
      Settings. On a phone it is in the menu drawer.

## 2. First board
- [ ] New board → name, colour, icon, card ID prefix → Create board. It has Idea, To do,
      In progress, Review, Done.
- [ ] Board settings: add a tag, rename a column, change a column colour, move the board in the
      sidebar.

## 3. Cards
- [ ] Add card in Idea. In the panel: description, priority, due date (tomorrow), estimate, tag,
      checklist item, link (only `http(s)` accepted), comment, a photo attachment.
- [ ] The tile shows the badges. Drag it to Done (it fades), Undo from the toast.
- [ ] Keyboard: focus a card, Space, arrows, Space moves it; Enter opens it.
- [ ] Views: List (sort by a column), Table, Timeline (the card sits on tomorrow).
- [ ] Card panel tabs: Checklist, Comments, Activity, Time. Start / stop the timer; add time by
      hand. Duplicate the card. Move it to another board. Previous / next card arrows.
- [ ] Filters: search, priority, tag, due, blocked; dragging is off while filtering.

## 4. Inbox (Skrzynka)
- [ ] Capture three ideas (Inbox field, Dashboard Quick capture, the "+" on a phone).
- [ ] Select two → **Move to…** → a board → a column. Toast says "2 moved to …". Esc clears.
- [ ] **Process inbox**: one idea at a time; rename it, Move to (board + column), Archive, Skip,
      Previous; keys M / A / S / → / ← / Esc. Ends with "Inbox zero".

## 5. Dashboard
- [ ] Deadlines: the card due tomorrow is under Due soon. Remove all near dates and give a card a
      date next month: the panel shows **Next up** with it.
- [ ] Overview: the Done vs open ring and percent; Due this week bars (tap a bar: it scrolls to
      Deadlines); "N blocked" opens the list (block a card first).

## 6. Activity
- [ ] All / Yours / Others / Claude, and 24 h / 7 d / 30 d. Undo a change from the list.

## 7. Archive
- [ ] Archive a card and a board. Restore one. Delete one permanently.
- [ ] **Delete all**: the dialog says what goes; confirm; the archive is empty.

## 8. Sharing (second user)
- [ ] Share the board with the second user as editor. They see the invitation on their
      Dashboard, join, move a card. Back as the first user: Activity → **Others** shows their name.
- [ ] Change them to viewer: they can look but not edit. Remove them.

## 9. Claude (MCP)
- [ ] Connect the app as a custom connector in claude.ai (test deployment).
- [ ] Ask Claude to list boards, create a card, move it. Activity → **Claude** shows each change;
      undo one.

## 10. Settings
- [ ] Account: name and photo. Appearance: dark mode and Polski (everything switches), then back.
- [ ] Security: turn two-factor login on and off. Data: download the JSON.
- [ ] Delete the account: every row goes (check the test project).
