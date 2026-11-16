# Apple Device Lifecycle Runbook

One page that takes an Apple device from purchase to reuse: onboarding, offboarding, and the inventory record that ties them together.

## How to read this

Every step carries one of two tags, so it is clear what was tested and what is a design.

- **[LAB]** Performed in the home lab on an iPhone or iPad enrolled in Jamf Now through Open Enrollment. Screenshots are in `screenshots/`.
- **[DESIGN]** The production process for company-owned Macs. It was not performed, because zero-touch enrollment needs Apple Business Manager, which is only available to a verified organization.

## Lab environment

| Item | Value |
|---|---|
| MDM | Jamf Now (free tier, up to 3 devices) |
| Enrollment method | Open Enrollment (user-initiated) |
| Lab device | See asset `LAB-001` in `data/inventory.csv` |
| Identity provider | Okta (design only) |
| Inventory | `data/inventory.csv`, checked by `tools/inventory_report.py` |

## 1. One-time setup

1. **[LAB]** Create the Apple Push Notification service (APNs) certificate and upload it to the MDM. Record the Apple Account used and the renewal date, because a lapsed certificate breaks management for every device.
2. **[LAB]** Build a baseline Blueprint: passcode required, a minimum passcode length, and one restriction that is easy to verify on the device.
3. **[LAB]** Turn on Open Enrollment with an access code.
4. **[DESIGN]** Link Apple Business Manager to the MDM so new purchases enroll automatically (Automated Device Enrollment).

## 2. Onboarding

### Company-owned Mac, sealed box to ready [DESIGN]

1. Buy the Mac from Apple or an authorized reseller linked to Apple Business Manager. The serial number appears there without anyone opening the box.
2. Assign the serial number to the MDM server and to the new hire's Blueprint.
3. Add the device to the inventory with status `in_stock`, then ship the sealed box to the new hire.
4. The new hire turns it on and joins Wi-Fi. Setup Assistant enrolls the Mac and applies the Blueprint with no IT hands on the device.
5. The Blueprint enforces disk encryption (FileVault), the passcode policy, Wi-Fi, and the standard apps.
6. Confirm in the MDM console that the device checked in and is compliant.
7. Update the inventory: status `assigned`, owner, and assigned date.

### Lab equivalent on iPhone or iPad [LAB]

1. Add the device to the inventory as `LAB-001` with status `in_stock`.
2. On the device, open the Open Enrollment link, enter the access code, and install the management profile.
3. Confirm the device appears in the MDM console and assign the baseline Blueprint.
4. Verify on the device that the passcode policy and the restriction took effect.
5. Update the inventory: status `assigned`, owner, assigned date, `mdm_enrolled` set to `yes`.

## 3. Offboarding

Order matters: access goes first, so a locked-out account cannot be used while the device is in transit.

1. **[DESIGN]** On the HR notice, suspend the user in the identity provider and revoke active sessions.
2. **[LAB]** Set the inventory status to `offboarding`.
3. **[LAB]** Send the remote Lock command from the MDM console and confirm the device locked.
4. **[DESIGN]** Send a prepaid return box and track it until the device arrives.
5. **[LAB]** Wipe the device from the MDM console, or remove management if the device cannot be erased. Record which one was done.
6. **[LAB]** Confirm the device no longer reports to the MDM, or shows as wiped.
7. **[LAB]** Update the inventory: clear the owner and set status `in_stock` for reuse, or `retired` if it is leaving the fleet.
8. **[DESIGN]** For a retired device, release the serial number from Apple Business Manager so the next owner can set it up.

## 4. Inventory rules

Each device has one row with an asset tag, model, status, owner, assigned date, and warranty end date.

| Status | Meaning | Owner |
|---|---|---|
| `in_stock` | Wiped and ready to assign | Empty |
| `assigned` | In use and enrolled in MDM | Required |
| `in_repair` | Out for service | Optional |
| `offboarding` | Locked and awaiting return or wipe | Required |
| `retired` | Released from MDM and out of the fleet | Empty |

`tools/inventory_report.py` enforces these rules and lists warranties that end within 90 days.

## 5. Lab evidence

| Step | Evidence | Status |
|---|---|---|
| APNs certificate created | `screenshots/01-apns.png` | Pending |
| Baseline Blueprint | `screenshots/02-blueprint.png` | Pending |
| Device enrolled | `screenshots/03-enrolled.png` | Pending |
| Policy applied on device | `screenshots/04-policy-on-device.png` | Pending |
| Remote lock | `screenshots/05-lock.png` | Pending |
| Wipe or management removed | `screenshots/06-offboarded.png` | Pending |
