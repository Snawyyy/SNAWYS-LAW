---
description: door open: alarm at 60 s, compressor pauses at 120 s, resumes 30 s after the door closes
---
# fr-door-compressor

Wiki: [[FR Updates]]
Date: 2026-11-03

- Running the compressor against an open door froze the back wall.
- After 120 s open (`DOOR_PAUSE_SECONDS`) the compressor pauses; it restarts 30 s after the door closes (`RESUME_DELAY_SECONDS`).
