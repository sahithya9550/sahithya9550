# Databricks runtime upgrade checklist

**[Try ShiftPilot AI](https://sahithya-shiftpilot-ai.onrender.com/) · [See the row-count trap](https://sahithya-shiftpilot-ai.onrender.com/?view=compare&case=1) · [Analyze a job locally](https://sahithya-shiftpilot-ai.onrender.com/analyze.html) · [Spark case studies](https://sahithya-shiftpilot-ai.onrender.com/?view=studies) · [Feedback](https://github.com/sahithya9550/ShiftPilot-Community/issues/new/choose)**

A team can get the same row count after a migration and still ship the wrong numbers. The interactive sample shows two orders before and after an upgrade. Both rows survive, but order 2 changes from $142 to $140.

## One-minute exercise

1. [Compare runtime images](https://sahithya-shiftpilot-ai.onrender.com/?target=16.4). Switch between the two 16.4 cards. The Scala 2.13 image adds a conflict for a library built against 2.12.
2. Select **Try revised libraries**. The example uses a universal Python wheel and a matching Scala artifact. Manual checks remain.
3. Choose **Output checks** and compare the changed total with the missing order. Pick **Matching output** to continue.
4. Select **Review change** and try both roles. This is a simulation using synthetic data. No workspace connection or signup is required.

## Copy into your next change ticket

| Field | Fill in |
| --- | --- |
| Change owner and independent reviewer | |
| Current and target runtime IDs | |
| Source version and input snapshot | |
| Isolated staging output location | |
| Acceptance limits and rollback trigger | |
| Previous job and artifact versions | |

### Before staging

- [ ] Verify the runtime is available on your cloud and cluster policy. Record the Python, Scala, Spark and JDK versions.
- [ ] Check the Python wheel tags and Scala binary suffixes. Confirm the packages exist for the target.
- [ ] Check JDBC support against the actual JDK. Run a read-only connection test in staging.
- [ ] Save the previous configuration and dependency versions. Disable schedules, notifications and production writes on the staging copy.

### Before approval

- [ ] Run both versions against identical input. Count duplicate keys before comparing rows.
- [ ] Compare schema, nulls, keys, changed values, totals and business rules. Document any accepted differences.
- [ ] Compare duration and actual hourly cost, including compute and DBUs.
- [ ] Test rollback and document how to reconcile any writes. Attach evidence to the ticket and obtain independent approval.

## What would help you?

[Email Sahithya](mailto:sahithya.mannu@gmail.com?subject=ShiftPilot%20feedback) with your source and target runtime versions, the hardest part of your upgrade and one check you wish were automatic. Please omit company data, logs, credentials and workspace URLs.

If the checklist helped, [star ShiftPilot](https://github.com/sahithya9550/ShiftPilot-Community) to bookmark it. ShiftPilot's application source stays private.
