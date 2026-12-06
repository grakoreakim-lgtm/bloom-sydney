# UK ETA — live page map (explore-live-uk, 2026-12-06)

Mapped with `node upload/explore-live-uk.js` (visible browser, fresh temporary profile, locale en-GB, fictional
sample data only). Output: `out/explore/uk-eta/` (map.txt, screenshots, page HTML). The web route is the
"Apply online" path on GOV.UK; the same guide also offers the UK ETA phone app.

## Route (in order)

| # | URL | Page | What is on it | Way on |
|---|---|---|---|---|
| 0 | `https://www.gov.uk/eta/apply` | GOV.UK guide "Apply for an ETA" | fee line, what you need, app vs online, Start now, After you apply, How long it lasts | `a.govuk-button--start` ("Start now") |
| 1 | `apply-for-an-eta.homeoffice.gov.uk/apply/electronic-travel-authorisation` → redirects to `…/easier-on-the-app` | "The easiest way to apply is on the app" | app benefits, "it should only take 10 minutes" (app), QR code, store links. **No Continue button.** | small link `a[href$="/help-downloading"]` "I cannot apply on the UK ETA app." |
| 2 | `…/apply/electronic-travel-authorisation/help-downloading` | "Help downloading the UK ETA app" | app troubleshooting; "You should apply online if: you cannot download the app / the person you are applying for is not with you" | link `a[href$="/how-to-apply"]` "Continue application online" |
| 3 | `…/apply/electronic-travel-authorisation/how-to-apply` | "How to apply" | numbered list (passport photo → face scan, not for children 9 and under → face photo → questions → pay); "Before you apply": one go, no saving, 20 min idle = timeout; privacy notice | `button` "Continue" (`btn:Continue`) |
| 4 | `…/electronic-travel-authorisation/<session-id>/electronic-travel-authorisation/enter-email-address` | "What email address do you want to use to receive your ETA decision?" | `#enter-email-address-value` (type=email, hint: "We will send a security code to this email address to check you can use it.") | `#enter-email-address` "Continue application" (also `#exit-button-enter-email-address` "Cancel application") |
| 5 | `…/<session-id>/electronic-travel-authorisation/check-your-email` | "Check your email" | "We have sent a 6 digit security code to: sample.traveller@example.com [Change]"; "use this code within 10 minutes"; `#check-your-email-value` (Security code, autocomplete one-time-code, numeric) | `#check-your-email` "Continue application" · "Resend security code" button — **STOP** |

`<session-id>` is a per-visit number in the path (e.g. `2021-2612-…`); it is not shown in the recording (no address bar).

## Validation seen
- Email page, empty → "Enter an email address" (error summary + inline "Error: Enter an email address").
- `sample.traveller@example.com` is accepted (the service sent the "Check your email" page).
- Security code page: not tested — typing a guessed code is not done.

## Cookie banners
- www.gov.uk: "Reject additional cookies" then "Hide cookie message" (done in `livePre`, before the intro card).
- apply-for-an-eta.homeoffice.gov.uk: its own banner on the first service page; "Reject analytics cookies" (a narrated
  `click` step), after which later pages show no banner.

## Where fictional data stops
The 6-digit security code is mailed to the address on page 4; `example.com` cannot receive it, so page 5 is the
end of what fictional data can reach. Everything after the code needs a real passport photo, a face scan and a face
photo (per page 3), then questions and payment — none of it is recorded, nothing is uploaded, nothing is paid.
There was no CAPTCHA and no account creation on pages 0–5.

## Facts on the pages (2026-12-06)
- £20 to apply online or through the UK ETA app; no refund; another website or app does not give a faster decision.
- Decision usually by email within a day, up to 3 working days; 16-digit ETA reference; ETA linked to the passport.
- Lasts 2 years or until the passport expires, whichever is sooner; any number of trips; up to 6 months per visit (/eta).
- App: scan passport and face with the phone; for someone else only if they are with you; otherwise apply online.
- Each traveller needs an ETA, including babies and children (/eta).

## Recording notes
- Steps: `forms/uk-eta-live-steps.js` (20 steps + intro / "after the code" / outro cards). The GOV.UK guide steps
  are pointer-only (`manual`), so the overlay frames the real sentences while the narration reads them.
- The fee is spoken with the date it was checked (`FEE_CHECKED`). Re-check `/eta/apply` before each recording.
- Each recording sends one code request to `sample.traveller@example.com` (page 4 → 5). Record once, do not loop.
