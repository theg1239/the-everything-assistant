# VTOP tasks

A student asks for a record, a file or a request. The Worker owns a short task id scoped to the signed-in user. It saves intent and named choices so a replacement container can replay reads. The model gets counts and a few matches. The card gets the list, fields or receipt. Credentials come from the campus login lease on each turn.

The proxy accepts listing on /vtop. A listing stops even at a single option and cannot supply a download selection or a write. The Worker resolves each table by name. A private child keyed by credentials and task can serve multiple calls. It takes credentials over stdin and reuses cli-top's normal login and command capture. A stock binary still runs once per call. /sync keeps its batch protocol.

A form gathers the portal's choices before review. A student action claims exactly one saved revision before sending a write. An interrupted claim permits readback only. A missing receipt is inconclusive unless VTOP explicitly refused. Files move to private student storage while the proxy still has them.

Verify against local fixtures only. Count actual child logins separately from turns and model input. Compare identical tasks on the same machine. A simulated portal cannot predict production latency or verify portal markup.
