# TS Heating

Element heat and the cutoff. `src/heat.js`.
- The thermistor reads 3 C low (`THERMISTOR_LAG_C`); the code adds it back before the cutoff check.
- `CUTOFF_C` is 240 C. Why not higher: [[ts-crumb-fire]].
