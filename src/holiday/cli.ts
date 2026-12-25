// npm run holiday            — показать, что включено
// npm run holiday new-year   — включить праздник
// npm run holiday off        — вернуть обычный сайт
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ACTIVE_HOLIDAY } from "./config";
import { parseHolidayArg, withActiveHoliday } from "./toggle";
import { HOLIDAY_IDS } from "./types";

const CONFIG_PATH = fileURLToPath(new URL("./config.ts", import.meta.url));
const USAGE = `Команды: npm run holiday off | ${HOLIDAY_IDS.map((id) => `npm run holiday ${id}`).join(" | ")}`;

const arg = process.argv[2];

if (!arg) {
  console.log(`Сейчас: ${ACTIVE_HOLIDAY ?? "обычный сайт, праздник выключен"}\n${USAGE}`);
} else {
  const id = parseHolidayArg(arg);
  if (id === undefined) {
    console.error(`Нет такого праздника: ${arg}\n${USAGE}`);
    process.exitCode = 1;
  } else {
    writeFileSync(CONFIG_PATH, withActiveHoliday(readFileSync(CONFIG_PATH, "utf8"), id));
    console.log(id ? `Праздник включён: ${id}` : "Праздник выключен, сайт в обычном режиме");
    console.log("Чтобы это попало на рабочий сайт, закоммитьте и запушьте src/holiday/config.ts");
  }
}
