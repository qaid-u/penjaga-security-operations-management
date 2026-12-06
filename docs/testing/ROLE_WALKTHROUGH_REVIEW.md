# Role walkthrough review

Date: 1 December 2026
Build: branch `remove-gemini-review` (HEAD `939350a`), frontend on `127.0.0.1:5173`, local `penjaga_db`
Accounts: seeded demo accounts `admin`, `ketua` and `amir`

## Method

1. Graphify was used to map the routes and API endpoints that each role can use (`src/App.jsx`, `backend/routes/*Routes.js`).
2. The app was run locally and used in the browser as each role, in the order that real work happens:
   - The guard (`amir`) submits a report.
   - The chief (`ketua`) confirms its category and approves it with follow-up required.
   - The admin (`admin`) creates the follow-up action.
   - The chief replies with progress.
3. A read-only database check confirmed what the browser showed (see "Test data and verification").

| Role | Pages | Score |
| --- | --- | --- |
| Pengawal Keselamatan | `/pengawal`, `/jadual`, `/laporan`, `/notifikasi`, `/kata-laluan` | 3/5 |
| Ketua Pengawal | `/dashboard`, `/jadual`, `/semakan`, `/tindakan`, `/3d-command-centre`, `/notifikasi` | 3/5 |
| Pentadbir Sistem | Chief's pages plus `/pengguna`, `/pos`, `/audit` | 3.5/5 |

The full chain from report to action progress works. The main problems are around it: rostering, notifications and admin safeguards.

## Pengawal Keselamatan (guard): 3/5

### Good
- The report form is clear. It has five numbered steps, a checklist that starts blank so each answer is deliberate, and camera or file evidence.
- After submitting, the guard immediately saw **Kebakaran / Critical**. That was correct for the smoke narrative. A note says the chief makes the final decision.

### Problems
- **A guard with no shift can report from any of the 17 posts.** Amir had no assignment, but the report was accepted. The chief's view does not show that he was not on duty.
- **The shift defaults to "Pagi" even at 7:52 PM.** It does not follow the time field.
- **Schedule notifications lead to an empty page.** "Tugasan baharu, Pos BDARA, 02/11/2026" opens "Tiada jadual", because past shifts are not listed. The notification also carries a "Medium" risk badge, which means nothing for a schedule change.
- Step 5 "Semak dan hantar" has no summary to check. Its label also runs into the "Hantar laporan" button with no gap.
- Every checklist button is labelled only "Ya", "Tidak" or "Tidak Berkaitan". A screen reader user cannot tell which question a button answers.
- The evidence picker shows the browser's English "Choose Files / No file chosen" inside a Malay form.

## Ketua Pengawal (chief): 3/5

### Good
- The Critical alert arrived as soon as the report was classified.
- The report document is strong:
  - It highlights the keywords that triggered the classification ("asap").
  - It shows the status steps (Dihantar → Diluluskan → Tindakan Susulan → Selesai).
  - It lists the full checklist and the review history.
- Approval is blocked until the chief says whether follow-up is needed ("Sila tentukan sama ada laporan ini memerlukan tindakan susulan atau tidak."). A confirmation dialog follows.

### Problems
- **The chief cannot start a roster for the current week.** The only way to create a week is "Salin ke minggu depan" (`copyWeek` in `backend/controllers/scheduleController.js`). It copies the previous week and needs at least one assignment selected. The latest week is 2–8 Nov 2026, with 52 unfilled slots on its first day. Reaching the week of 30 Nov therefore takes four copies in a row. This is why the guard has no shifts, and it is the most serious gap in daily use.
- Confirming the category and approving the report are two separate steps on the same screen. The checkbox "Pertimbangkan kategori ini untuk latihan selepas saya meluluskan laporan" is hard to understand at that point.
- The chief does the work on the ground and reports progress, but only the admin can change an action's status. The test action stayed "Baru" after the chief's reply.
- **The chief gets no notification when the admin creates an action.** `backend/controllers/actionController.js` only notifies on progress replies and admin update requests.
- The review queue is sorted by date, not by risk. The Critical report was on top only because it was the newest.
- In the report modal, the sticky header covers rows of the content below it while scrolling.

## Pentadbir Sistem (admin): 3.5/5

### Good
- The dashboard is honest. An empty period says "Belum cukup data untuk dibandingkan" instead of showing invented numbers.
- The audit trail has 24-hour security counters, period filters and CSV export.
- The 3D command centre loads the building model and clearly marks the post markers as "Anggaran" (estimates).

### Problems
- **Changing a user's role in the dropdown saves immediately, with no confirmation** (`src/pages/UsersPage.jsx:75`). One mis-click can make a guard an admin. Status changes already use a `ConfirmModal`, so role changes should too.
- At 1024px wide, the user list squeezes names and emails into broken pieces ("Pengawa / l Amir", "amir@pe / njaga.loc / al").
- The default dashboard period (18 Nov – 1 Dec) shows 0 reports, while 37 reports have been waiting more than 7 days. The backlog is the real story, and it sits further down the page.
- The follow-up action form:
  - "Pegawai bertanggungjawab" is free text, not a link to a user account.
  - Priority defaults to High even when the report is Critical.
- Audit times use the US format ("12/1/2026, 7:50:48 PM"), while the rest of the app uses Malay dates. Logins are filed under module "Operasi".
- The 3D view first loads with the building at the bottom of the frame and the top half of the canvas empty.

## Test data and verification

The walkthrough left these records in the local `penjaga_db`. A read-only Node script checked them against the database. All checks passed.

| Record | Database state |
| --- | --- |
| Report #139 "Asap di bilik utiliti lobi" | Guard `id_pengguna` 3, Pos Lobi Utama, shift Petang, `tahap_risiko` Critical |
| NLP result | `kategori_dikesan` Kebakaran, `skor_risiko` 95, Critical. NLP job `completed` after 1 attempt. |
| Review | `tbl_pengesahan_laporan` #65: `Diluluskan` by the chief, with note "Sah. Panel elektrik perlu diperiksa juruteknik." |
| Category confirmation | `tbl_model_labels` row: Kebakaran, `training_allowed = false`. `services/automaticLearning.js` only trains on labels with `training_allowed = true`, so this report is excluded from training. |
| Follow-up action #48 | Officer "Ketua Pengawal Rahman", priority Critical, start 2026-12-01, status `Baru` |
| Progress note | `Kemaskini Ketua`: "Juruteknik telah periksa panel. Kabel longgar diganti, suis dihidupkan semula 9.15 malam.", not yet seen by admin |
| Notifications | Critical alert to 2 chiefs. "Tindakan susulan diperlukan" and "Kemajuan tindakan baharu" to 2 admins. "Semakan Laporan #139" to the guard. **None to the chief when action #48 was created.** |

Correction to the first summary: confirming the category does write a row to `tbl_model_labels`. Leaving the training box unticked only sets `training_allowed = false`.

Open question: the report's own `id_kategori_insiden` stays `null` after the chief confirmed Kebakaran. The confirmed category lives only in `tbl_model_labels`. Check whether reports and exports should read it from there.

## Environment issue

The frontend talks to an API on port 3000 that was started at 6:15 PM, before the Gemini review was removed. That old process still sends the alert text "…walaupun analisis atau semakan AI berbeza". The code on disk (`backend/services/nlpJobs.js:35`) now says "…walaupun analisis berbeza". Restart the API before any demo or thesis screenshots.

## Not covered

- Guard check-in and check-out
- CSV and PDF schedule import
- Password change
- Mobile layout
- Uploading real evidence files
- Report rejection
- The admin "minta kemas kini" request loop

## Status after fixes (branch `role-review-fixes`)

Verified with `npm run check`, `npm run test:backend` (161 of 161 pass) and the phase8 browser specs on Edge. The week creation, the review queue order, the off-duty badge and the guard form defaults were also checked by hand in the browser.

| Problem | Status |
| --- | --- |
| Chief cannot create the current week | Fixed. `POST /mingguan` and a "Cipta minggu baharu" control. A Monday-only, overlap-checked draft week is created. |
| Schedule notification opens an empty page | Fixed. Guards also see their shifts from the last 14 days under "Tugasan lepas". |
| Shift defaults to "Pagi" | Fixed. It follows the time field and today's assignment. "Office Hour" was added to the list. |
| Guard can report with no shift | Report still accepted. The chief now sees a "Tiada tugasan direkod" badge and a warning in the detail. It does not check which shift the guard was on. |
| Step 5 has no summary, label touches button | Fixed. |
| Checklist buttons have no context | Fixed. Each has an `aria-label` and `aria-pressed`. |
| English file picker | Fixed. "Pilih fail" and "N fail dipilih". |
| Training checkbox wording, weak confirmation feedback | Fixed. |
| Review queue not sorted by risk | Fixed for the "Menunggu" tab. |
| Sticky modal header hides rows | Fixed. The body scrolls below the header. |
| Role change saves with no confirmation | Fixed. A confirmation dialog names the user and both roles. |
| User list breaks at 1024px | Fixed in code, not re-checked in a browser at that width. |
| Chief not told when an action is created | Fixed. |
| Action form: priority, start date, officer | Fixed. Priority follows the report, the start date is today, and chief names are suggested. |
| Audit dates in US format, module "Operasi" | Fixed in the display only. Login and logout rows show "Akaun". Stored rows and the CSV are unchanged. |
| Risk badge on schedule notifications | Fixed. |
| Dashboard hides the backlog | Fixed. "Tindakan sekarang" now comes first. |

Not fixed:
- **3D view framing.** The camera deliberately aims at 22% of the model height (`overviewPose` in `modelGeometry.js`). Changing it needs a look at the real model bounds.
- **Action status.** The chief still cannot change an action's status. This is a business rule, not a bug.
- **Confirmed category.** `id_kategori_insiden` on the report is still empty after the chief confirms. This needs a decision.
- **Old API process.** It was restarted for this check. Do the same before any demo.

## Second round (2 December 2026, merged code on `main`)

The same three roles were walked again on `main` after PRs #11 and #12 merged. Accounts: `amir`, `ketua`, `admin`.

### Confirmed fixed
| Area | Result |
| --- | --- |
| Chief: roster | The schedule page opens on the current week with today selected. "Cipta minggu baharu" had already created 30 Nov – 6 Dec. The chief assigned amir to Pos Lobi Utama (Pagi) for today. |
| Guard: report form | The assignment prefilled post and shift. Step 5 shows "Pos / Syif / Tarikh / Checklist 7 / 7 / Lampiran". Checklist buttons carry an `aria-label` and `aria-pressed`. The file picker reads "Pilih fail / Tiada fail dipilih". |
| Chief: review queue | The pending list shows Critical reports first. Reports with no roster entry carry "Tiada tugasan direkod". Report #140, which was rostered, carries no badge. |
| Chief: report modal | The header stays fixed and the checklist rows scroll below it. The training checkbox wording is plain. Confirming the category shows "✓ Kategori disahkan: Rondaan Biasa". |
| Admin: users | At 1024px, names and emails no longer break mid-word. Changing a role asks "Tukar peranan pengguna?", names both roles, and cancelling keeps the old role. |
| Admin: actions | Chief names are suggested. Priority follows the selected report (Critical, High, Medium tested). The start date defaults to today. |
| Admin: audit and dashboard | Audit dates use the Malay format, and login and logout rows show module "Akaun". The dashboard opens with "Tindakan sekarang" (4 / 19 / 1 and "24 laporan High/Critical menunggu semakan"). |

### New findings
1. **Check-in fails with "Gagal mengemas kini kehadiran" (HTTP 500).** The local `penjaga_db` has no unique index on `tbl_kehadiran_tugas(id_jadual)`, but `checkAttendance` inserts with `ON CONFLICT (id_jadual)`. `schema.sql:234` creates `uq_kehadiran_jadual`, yet no migration adds it, so a database created before that line was added cannot record attendance. The database has no duplicate rows, so adding the index is safe. **Fixed** by migration `012_unique_attendance_and_action_indexes.sql`, which also restores `uq_tindakan_laporan` (one follow-up action per report), missing from the same database. After applying it, amir checked in ("Hadir") and checked out ("Selesai"). The guard still sees only a generic error if a similar failure happens again.
2. **Guards see draft assignments and are offered "Check-in".** The week was still "Draf", yet amir's schedule showed the duty with a "Draf" label and a Check-in button. Decide whether guards should see a week only once it is "Disahkan".
3. **Not covered in either round:** CSV and PDF schedule import, password change, report rejection, and uploading real evidence files.

### Test data left in `penjaga_db`
- Draft week 30 Nov – 6 Dec 2026, created by the chief
- One assignment: amir, Pos Lobi Utama, Pagi, 2 Dec, with a recorded check-in and check-out
- Report #140 "Rondaan pagi lobi", classified Rondaan Biasa / Low, category confirmed, approved with no follow-up. Its training label is excluded from training.
