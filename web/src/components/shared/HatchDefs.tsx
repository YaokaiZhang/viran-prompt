/** Shared SVG defs: the 45° stop hatch used for every "empty / stop" fill. */
export function HatchDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
      <defs>
        <pattern id="hatch-stop" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#ffffff" fillOpacity="0" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#D23A1E" strokeWidth="1.5" />
        </pattern>
        <pattern id="hatch-ghost" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#C9C9C9" strokeWidth="1.5" />
        </pattern>
        <pattern id="hatch-wait" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="#E4E4E4" strokeWidth="1" />
        </pattern>
      </defs>
    </svg>
  );
}
