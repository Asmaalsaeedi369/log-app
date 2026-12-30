// Writes a LAS 2.0 file with the input curves plus the calculated ones:
// VSH, PHIE, SW, the lithology volumes and a pay flag. At every depth
// VSH + VSAND + VLIME + VDOLO + VANHY + VSALT + PHIE = 1.

import { MATRIX, ROCK, type Rock } from "./lithology";
import type { Computed } from "./quicklook";
import { PARAM_META, type Num, type Well } from "./well";

const NULL = -999.25;

function headerLine(mnemonic: string, unit: string, data: string, description: string) {
  return ` ${mnemonic.padEnd(5)}.${unit.padEnd(6)} ${data.padStart(22)} : ${description}`;
}

export function buildLas(well: Well, computed: Computed): string {
  const c = well.curves;

  // Volume of one rock type: whatever is left after shale and porosity.
  const volume = (rock: Rock): Num[] =>
    computed.rock.map((r, i) => {
      if (r === null) return null;
      if (r !== rock) return 0;
      return Math.max(0, 1 - (computed.vsh[i] ?? 0) - (computed.phie[i] ?? 0));
    });
  const rockColumns: [string, Rock][] = [
    ["VSAND", "sandstone"],
    ["VLIME", "limestone"],
    ["VDOLO", "dolomite"],
    ["VANHY", "anhydrite"],
    ["VSALT", "salt"],
  ];

  const columns: { name: string; unit: string; description: string; values: Num[] }[] = [
    { name: "GR", unit: "GAPI", description: "Gamma ray", values: c.gr },
    { name: "RT", unit: "OHMM", description: "Deep resistivity", values: c.rt },
    { name: "RHOB", unit: "G/C3", description: "Bulk density", values: c.rhob },
    { name: "NPHI", unit: "V/V", description: "Neutron porosity (sandstone units)", values: c.nphi },
  ];
  if (c.rm) columns.push({ name: "RM", unit: "OHMM", description: "Medium resistivity", values: c.rm });
  if (c.rs) columns.push({ name: "RS", unit: "OHMM", description: "Shallow resistivity", values: c.rs });
  if (c.dt) columns.push({ name: "DT", unit: "US/F", description: "Sonic", values: c.dt });
  if (c.cali) columns.push({ name: "CALI", unit: "IN", description: "Caliper", values: c.cali });
  if (c.bs) columns.push({ name: "BS", unit: "IN", description: "Bit size", values: c.bs });
  columns.push(
    { name: "VSH", unit: "V/V", description: "QuickLook shale volume", values: computed.vsh },
    { name: "PHIE", unit: "V/V", description: "QuickLook effective porosity", values: computed.phie },
    { name: "SW", unit: "V/V", description: "QuickLook water saturation", values: computed.sw },
    ...rockColumns.map(([name, rock]) => ({
      name,
      unit: "V/V",
      description: `QuickLook ${ROCK[rock].label.toLowerCase()} volume`,
      values: volume(rock),
    })),
    {
      name: "PAY",
      unit: "",
      description: "QuickLook pay flag (1 = pay, 0 = not pay)",
      values: computed.pay.map((pay) => (pay ? 1 : 0)),
    },
  );

  const out: string[] = [];
  out.push("~Version Information");
  out.push(headerLine("VERS", "", "2.0", "CWLS LOG ASCII STANDARD - VERSION 2.0"));
  out.push(headerLine("WRAP", "", "NO", "ONE LINE PER DEPTH STEP"));
  out.push("~Well Information");
  out.push(headerLine("STRT", "FT", well.top.toFixed(4), "START DEPTH"));
  out.push(headerLine("STOP", "FT", well.base.toFixed(4), "STOP DEPTH"));
  out.push(headerLine("STEP", "FT", well.step.toFixed(4), "STEP"));
  out.push(headerLine("NULL", "", NULL.toFixed(4), "NULL VALUE"));
  out.push(headerLine("WELL", "", well.name, "WELL"));
  out.push("~Curve Information");
  out.push(headerLine("DEPT", "FT", "", "Depth"));
  for (const col of columns) out.push(headerLine(col.name, col.unit, "", col.description));
  out.push("~Other Information");
  out.push(" Exported from QuickLook. Quick-look results: check before use.");
  out.push(` Net pay ${computed.netPay.toFixed(1)} ft. Averages are over pay samples only.`);
  for (const zone of well.zones) {
    out.push(` FORMATION: ${zone.name} @ ${zone.top.toFixed(1)} | MATRIX=${zone.matrix}`);
  }
  for (const zone of well.zones) {
    const values = PARAM_META.map((p) => `${p.key}=${zone.params[p.key].toFixed(p.decimals)}`);
    out.push(
      ` PARAMETERS ${zone.name}: matrix=${MATRIX[zone.matrix].label}, ${values.join(", ")}`,
    );
  }
  out.push("~ASCII Log Data");
  for (let i = 0; i < c.depth.length; i++) {
    let row = c.depth[i].toFixed(2).padStart(11);
    for (const col of columns) {
      row += (col.values[i] ?? NULL).toFixed(4).padStart(11);
    }
    out.push(row);
  }
  return out.join("\n") + "\n";
}
