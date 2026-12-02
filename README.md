# Teacher Planner

A timetable-driven planner for teachers that runs in the browser on a phone, laptop, home desktop or school PC, with nothing to install.

New to the planner? Start with [Getting started](GETTING-STARTED.md).

Built in Rapid Application Development cycles: each prototype is used in real school weeks and reviewed before the next one starts.

## Break and lunch: duties and clubs

- Break and lunch are never lessons: no plans, homework, classes or seating. In Setup, each bell time has a **Break** tick; names with break, lunch or recess are ticked for you.
- On the day view, each break shows **Add a duty or club**: say where you're on duty, and/or the club or intervention you run and its room. It repeats every week on that weekday. The week view and the Setup grid show the same.
- A class name that an older setup put in a break slot is read as a duty if it mentions one, otherwise as a club.

## Prototype P7: seating plans (current)

- Open a class and choose **Seating plan**. Each class has its own room, which syncs to your other devices.
- **Arrange desks**: start from a layout (rows of pairs, groups of four, horseshoe, computer room, single rows or an empty room), set the rows and columns, tap squares to add or remove desks, or copy the room from another class.
- **Seat pupils** by register number: tap a number and then a desk, tap a seated pupil and then another desk to move or swap them, or drag on a computer. **Fill in order**, **Shuffle** and **Clear seats** can all be undone.
- **Print** it, viewed from the front of the room or from the back. No names are stored until class lists arrive.

## Prototype P6: projector board

- **Board** in the menu, or **Projector board** on a lesson page, opens a two-column board for the class: a happy face for pupils doing well, a sad face for warnings.
- Type a name and add it to either side. On the sad side, +1 adds a warning; the third shows as a detention. Arrows move someone across, × takes them off.
- Three sizes for the floating and pop-out board, picked on the Board page: **Standard**, **Compact** (a small corner window, buttons show on hover) and **Strip** (a short bar with names side by side).
- **Float on top of slides** (Chrome and Edge) opens a small window that stays above PowerPoint and Google Slides; drag it to the projector screen. **Pop out** opens the board in its own window, with a full-screen button. Changes show in every open copy.
- **Live from your phone**: when signed in, an open board joins a private live relay for your account. Add or move a name on your phone's Board page and it appears on the projector straight away (and the other way round). A board that opens asks the others for what they're showing. Needs the board relay part of `supabase/setup.sql` run once.
- Names are never saved on the server: the relay only passes them on. Each device keeps the board apart from the synced planner, it starts empty each day and when you change class, and Sign out and clear removes it.

## Prototype P5: units and cover

- **Key stage per class**: guessed from the class name (7, 8 and 9 are KS3) and changeable on the class page. The Classes page shows it.
- **KS3 half-term rule**: KS3 units never run past one half term. When Push on, a disrupted day or Roll on moves a KS3 plan past the last lesson before a holiday, that plan is dropped instead of carried on, and the message says which one went. Roll on drops the rest of a unit that would cross a break, and the next unit starts after it. Undo brings it back. A holiday of three or more weekdays counts as a break; single INSET days and bank holidays don't. Other key stages carry on as before.
- **Units travel with plans**: a lesson's unit moves with its plan when it is pushed, copied or rolled on. Set or change a lesson's unit on its page; imports fill it in.
- **Unit coverage**: the class page lists this year's units in order, with lessons taught out of lessons planned, the dates they run, and a warning when a KS3 unit runs past a holiday.
- **Cover pack**: from the day view, choose **Make a cover pack for this day**. It lists every lesson with class, room, plan, resource links (printed with their web address) and homework to collect or set. Add notes for the whole day and instructions for each lesson, then Print.

## Prototype P4: import a scheme of work

- Open a class and choose **Import scheme of work**.
- Copy the table from Word, Excel, Google Sheets or Google Docs and paste it in, upload a .csv or saved web page, or fetch a web page by its address (pages on the planner's own site, such as the KS3 curriculum page, always work). Hyperlinks come across as lesson links.
- Three layouts: one row per lesson; a delivery calendar with one row per week and lessons across the columns (pick which side-by-side calendar to use); or a curriculum document with a numbered list of lessons under each unit heading (pick which units).
- Say what each column holds (lesson title, plan, links, homework, unit). The app guesses from the headings.
- Pick the first lesson date, how many lessons each row fills, and whether to keep or replace lessons that already have a plan.
- The preview shows which lesson each row lands in. Weekends, holidays, disrupted days and lessons already pushed on are skipped; rows like "Half term" are left out.
- Homework in a row is set in that lesson and due the next lesson (or a few lessons later).
- Every import can be undone from the same page later, on any signed-in device.

## Prototype P3: classroom workflow

- **Copy a plan** to another lesson of any class from the lesson page (title, plan and links)
- **Push on**: move a plan to the class's next lesson; the plans after it move on too, until a lesson with no plan takes up the slack
- **Disrupted day**: on the day view, say what's happening (mock exams, trip, snow day), tick the lessons you'll lose, and they all push on. The day is labelled on the day and week views
- **Roll lessons on**: on a class page, copy every planned lesson in a date range, in order, into a class's lessons from a start date (next year, or a parallel class)
- **Undo**: every copy, push, disruption and roll offers Undo, and undo syncs too
- **Homework**: set it in a lesson, due in a later lesson of that class. Tick hand-ins by register number (no names stored), see "x of y handed in" on the day view, and mark it finished when you stop chasing
- Homework, disrupted days and class sizes sync like everything else; the server needs no changes

## Prototype P2: sign-in, sync and links

- **Account**: sign in with email and password on each device; the planner syncs between them
- **Works offline**: every change is saved on the device first and synced when you're back online; for each lesson note, task and the setup, the most recent edit wins
- **Lesson links**: paste Google Slides, Docs, Sheets, Drive, Classroom, YouTube or any web link; the day view shows how many each lesson has
- **Shared computers**: "Sign out and clear this device" removes the planner from that browser
- **Delete my planner from the server** on the Account page
- Demo data is never uploaded

### Setting up Supabase (once)

1. Create a Supabase project in the London region.
2. In **SQL Editor**, run [`supabase/setup.sql`](supabase/setup.sql). It creates one table with row-level security, so each user can only read their own planner.
3. In **Authentication → URL Configuration**, set the Site URL to the address of the planner (for example `https://mxcoad.github.io/teacher-planner/`).
4. Put the Project URL and the anon / publishable key in [`js/config.js`](js/config.js). Never put the service_role or secret key in this repository.

Without a config the planner still works, saved on the device only.

## Prototype P1: timetable core

Your timetable, term dates, lesson plans and tasks are saved in the browser on the device you use. Syncing between devices arrives in P2.

- **Welcome**: import a `timetable-setup.json` saved from the [Timetable to Calendar](https://mxcoad.github.io/timetable-to-calendar.html) tool, start from scratch, or try demo data
- **Setup**: first and last day of teaching, holidays and days off, day patterns (which weekdays use which bell times), bell times, the timetable grid with class and room, and class colours
- **Today and Week**: built from the timetable; weekends, holidays and days outside term show as days off
- **Lesson**: a title and plan for each lesson, saved as you type
- **Classes**: every lesson of a class from last week to four weeks ahead
- **To do**: tasks saved on the device
- **Backup**: download everything as one file, and restore it with Import

P0 (the clickable mock-up) is in the history of this repository.

## Running it

Plain HTML, CSS and JavaScript, with no build step. Serve the folder with any static server, for example:

```
python3 -m http.server 8000
```

then open http://localhost:8000. It is installable from Chrome ("Install app" or "Add to home screen") and works offline after the first visit.
