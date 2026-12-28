# Nuskha

Plain-language prescription explanation, grounded follow-up Q&A, family audio sharing, and keypad-phone reminder calls for Indian households.

## People

**User**:
The account holder who uploads **Scans**, configures preferences, and manages **Prescriptions** for one or more **Patients**.
_Avoid_: Account, client

**Patient**:
The person named or labeled as taking the medicines on a **Prescription**.
_Avoid_: Person, profile

**Family Member**:
A designated recipient who receives a **Share Link** or an **Escalation Call** when a **Patient** misses a dose, reports a side effect, or triggers an emergency.
_Avoid_: Contact, relative, caregiver (when referring to the recipient role)

## Documents

**Scan**:
A single upload attempt containing one or more **Pages**.
_Avoid_: Upload, capture

**Page**:
One image or PDF sheet inside a **Scan** that is either accepted as a prescription sheet, skipped as non-prescription or mixed, or dropped as a duplicate.
_Avoid_: Photo, sheet

**Prescription**:
The accepted, merged set of **Medicine Lines** produced from a **Scan**.
_Avoid_: Paper, script, scan (when referring to the resulting medicines)

**Medicine Line**:
One prescribed medicine entry on a **Prescription**, carrying fields such as name, strength, frequency, food timing, and duration, each marked with a **Clarity State**.
_Avoid_: Item, row, drug

**Clarity State**:
The confidence label assigned to a field on a **Medicine Line**: **Verified** (readable), **Uncertain** (needs confirmation with a doctor or pharmacist), or **Missing** (absent or illegible and never guessed).
_Avoid_: Confidence status, ok/check/missing

**Strip Check**:
A comparison of a medicine blister strip photo against the **Medicine Lines** on a **Prescription**.
_Avoid_: Pill scan, verification

## Conversations and Sharing

**Conversation**:
A thread grouping one or more **Prescriptions** for history comparison and their spoken or typed follow-up Q&A turns.
_Avoid_: Chat, session, thread

**Share Link**:
A time-limited, audio-only link holding the stitched explanation of a **Prescription** for a **Family Member**.
_Avoid_: Export, public link

**Reading**:
A self-reported blood pressure or blood sugar measurement recorded for a **Patient**.
_Avoid_: Vital, metric, log

## Calls and Actions

**Reminder Call**:
An outbound phone call placed to a **Patient** on any basic phone to read their **Prescription** and ask whether doses were taken.
_Avoid_: Call, check-back, campaign

**Escalation Call**:
An outbound phone call placed to a **Family Member** after a **Reminder Call** uncovers a missed dose, a stopped medicine, a side effect, or an emergency.
_Avoid_: Alert call, call, callback

**In-Call Tool**:
A structured action triggered during a **Reminder Call** on the **Patient**'s behalf (refill request, purchase record, reminder time change, side-effect report, lab test booking, price check, **Reading** log, or emergency escalation).
_Avoid_: Tool call, function call, agent call

---

> This explains what your prescription says. It does not give medical advice. Confirm doses with your doctor or pharmacist.
