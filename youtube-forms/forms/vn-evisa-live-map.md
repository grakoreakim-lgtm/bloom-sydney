# Vietnam e-Visa — live page map (explore-live-vn, 2026-12-06)

Mapped with `node upload/explore-live-vn.js` (headed, fresh temporary profile, fictional sample traveller only).
No image was uploaded, nothing was submitted, no account was created; "Next" was pressed once on the filled form with
every non-GET request blocked, only to read the validation messages. Raw output: `out/explore/vn-evisa/` (not committed).

## Site facts seen on the official pages that day

- Home `https://evisa.gov.vn/`: "Viet Nam e-Visa is valid for a maximum of 90 days, for single or multiple entries";
  "E-visa fee: 25 USD for a single-entry visa / 50 USD for a multiple-entry visa"; the fee "is non-refundable in case the
  visa is not granted"; e-Visa holders "must enter and exit Viet Nam through international border gates designated by
  the Government". Three steps: Fill out the application form → Complete payment → Receive e-Visa (by email or on the site).
- Form header: a 3-step wizard **1 Fill out the Application form → 2 Review application form → 3 Payment**.
- Photo rule on the form: "newly taken, photo size 4x6 cm, jpg, jpeg format, size <2MB, straight face, no hat, no glasses,
  formal clothes, white background. Only upload 1 passport data page, upload clear photos, no lost corners".
  File inputs accept `image/png, image/jpg, image/jpeg`. The page shows SAMPLE illustrations in both upload boxes.
- Name rule: "Enter name as on the ICAO line in the passport; if the passport contains only the Surname or Given names,
  just enter Given names" (so Surname has no red star).
- Not seen on page 1: a CAPTCHA, processing time, minimum passport validity. Review and Payment pages were not reached.

## Technical notes

- Vue 3 + Ant Design Vue SPA. Static assets are served by nginx that sometimes answers part of the ~40 parallel script
  preloads with **HTTP 400** → the app stays blank (seen on several loads in a row). `lib/live-throttle.js` loads
  `/assets/**` four at a time with one retry; `liveReady: 'btn:Apply now'` waits for the app and reloads once at most.
- The API (`api.evisa.gov.vn`) answers `get-user-info` with 401 for a visitor (normal, logged out). Lists come from
  public GETs: `dm-qt` (nationalities), `dm-lhc` (passport types), `dm-md` (purposes), `dm-ck` / `dm-ck/get-all-nc`
  (border gates), `dm-tinh-tp` (provinces), wards per province. Typing an email calls `check-email-status-client` (GET).
- Select drop-downs are virtual lists (`.ant-select-dropdown .ant-select-item-option`, scroll `.rc-virtual-list-holder`).
  Date fields are Ant date pickers; typing `DD/MM/YYYY` + Enter commits the value.

## Entry path

1. Home → **Apply now** (`btn:Apply now`, the only "Apply now" button).
2. A NOTE dialog (`.modal.is-active`) with the declaration instructions (answer in English, truthfully; multiple choice
   ticks; "Others" needs details; dishonest info → denied; only for foreigners outside Viet Nam; only listed border gates,
   with the land/air/sea gate lists; UTC+07:00). Two checkboxes, both required — **Next is disabled until both are ticked**:
   - "Confirm compliance with Vietnamese laws upon entry" (`.modal.is-active .ant-checkbox-wrapper@@0`)
   - "Confirmation of reading carefully instructions and having completed application" (`@@1`)
   - Cancel / **Next** (`btn:Next` — the only "Next" on the home page) → `https://evisa.gov.vn/e-visa/foreigners`.

## The application form (one long page), in on-screen order

`*` = red star (required). Ids are `basic_<name>`.

| Section | Field | Selector | Type / values |
|---|---|---|---|
| Images | Portrait photography * | `#basic_anhMat` (file) | jpg/jpeg/png, 4x6, <2MB — **never uploaded by us** |
| | Passport data page image * | `#basic_anhHoChieu` (file) | — **never uploaded by us** |
| 1 Personal | Surname (Last name) | `#basic_ttcnHo` | text, max 50 |
| | Middle and given name (First name) * | `#basic_ttcnDemVaTen` | text, max 50 |
| | Date of birth * | radio Full / Only year is known (Full default) + `#basic_ttcnNgayThangNamSinhStr` | date picker DD/MM/YYYY |
| | Sex * | `#basic_ttcnGioiTinh` | select: Male, Female |
| | Nationality * | `#basic_ttcnMaQt` | searchable select, 204 entries; "KOREA" → `Korea (South)`, `Korea Democratic Peoples Republic of` |
| | Identity Card | `#basic_ttcnCccd` | text, optional |
| | Email * | `#basic_ttcnEmail` | text; checkbox **"Agree to create account by email" is ticked by default**; after an email is typed a banner says "We'll send an email to … to active your e-Visa Viet Nam account" |
| | Religion * | `#basic_ttcnTonGiao` | text, required |
| | Place of birth * | `#basic_ttcnNoiSinh` | text, required |
| | Re-enter Email * | `#basic_ttcnConfirmEmail` | text |
| | 3 yes/no rows | `.pt-5.border-b@@0..2` | other passports used to enter VN / multiple nationalities / violations — all default **No** |
| 2 Requested | To issue e-Visa for | `#basic_nddnTtDeNghi` | radio Single-entry (default) / Multiple-entry |
| | Grant e-Visa valid from * / To * | `#basic_nddnTtdtTuNgayStr`, `#basic_nddnTtdtDenNgayStr` | date pickers (today+30 / +46 accepted) |
| 3 Passport | Passport * | `#basic_hcSo` | text, max 20 |
| | Issuing Authority/Place of issue | `#basic_hcNoiCap` | text, optional |
| | Type * | `#basic_hcLoai` | select: Ordinary passport, Diplomatic passport, Official passport, Other |
| | Date of issue * / Expiry date * | `#basic_hcNgayCapStr`, `#basic_hcGiaTriDenStr` | date pickers |
| | Do you hold any other valid passports | radio | default No |
| 4 Contact | Permanent residential address * | `#basic_ttllDcThuongTru` | text |
| | Contact address * / Telephone number * | `#basic_ttllDcLienHe`, `#basic_ttllSdt` | text |
| | Emergency contact: Full name * / Current residential address * / Telephone number * / Relationship * | `#basic_ttllLlHoTen`, `#basic_ttllLlNoiOHienTai`, `#basic_ttllLlSdt`, `#basic_ttllLlQuanHe` | text, all required |
| 5 Occupation | Occupation, Occupation Info, Company/Agency/School name, Position, Address, Phone | `#basic_nn…` | all optional; Occupation select: Businessman, Employee, Official, Others, Retired, Student, Unemployed |
| 6 Trip | Purpose of entry * | `#basic_ttcdMucDich` | select: Tourist, Visiting relatives, Working, Business, Other |
| | Intended date of entry * | `#basic_ttcdThoiGianNcStr` | date picker |
| | Intended length of stay in Viet Nam * | `#basic_ttcdSoNgayTamTru` | text (days) |
| | Phone number (in Viet Nam) | `#basic_ttcdSdt` | optional |
| | Residential address in Viet Nam * | `#basic_ttcdDcTamTru` | Ant **AutoComplete** — free text is accepted (no suggestions seen) |
| | Province/city * | `#basic_ttcdTinhTp` | searchable select, **34** entries (post-2025 merger), e.g. `DA NANG City`, `HO CHI MINH City`, `HA NOI City` |
| | Ward / commune * | `#basic_ttcdPhuongXa` | searchable select, filled after the province (DA NANG City: 94, incl. `HAI CHAU WARD`, `HOI AN WARD`) |
| | Intended border gate of entry * / exit * | `#basic_ttcdNcCuaKhau`, `#basic_ttcdXcCuaKhau` | searchable select, 79 gates (airports, land ports, seaports), e.g. `Da Nang International Airport`, `Da Nang Seaport`, `Noi Bai Int Airport` |
| | Committed to declare temporary residence … | `#basic_ttcdCqTcCamDoan` (checkbox) | not starred; ticked in the video |
| | 3 yes/no questions | Agency/Organization/Individual contact in VN; `.pt-5.border-b@@3` been to VN in the last year; `@@4` relatives in VN | default No |
| 7 Children | Table (Full name, Sex, Date of birth, Portrait, Add/delete) | — | only for children under 14 on the same passport |
| 8 Expenses | Intended expenses (USD), Did you buy insurance? (Yes/No), Who will cover the trip's expenses (Personal/Company) | `#basic_kpbh…` | optional |
| Declaration | "I hereby declare … the application fee is not refunded if the application … is denied." | `form.ant-form > div > label.ant-checkbox-wrapper` | **Next stays disabled until this is ticked** |
| Buttons | Cancel / **Next** | `.steps-content .flex.justify-center.mt-5 > button:last-child` | Next → step 2 Review |

## Required-field behaviour

- Pressing Next with everything filled except the two images: stays on `/e-visa/foreigners`, no request is sent, and red
  messages appear under the uploads: **"Please enter Portrait photography"**, **"Please enter Passport data page image"**.
  With the address left empty there is also "Please enter Residential address in Viet Nam".
- So without real images the wizard cannot reach Review / Payment. Our recording stops on this page, pointing at Next.

## Not mapped (needs real images, which we never upload)

Step 2 Review application form, any CAPTCHA there, step 3 Payment (amount shown, payment gateway), the registration code.
