// R1.3: every piece of screen text lives in this folder, one file per area.
// English is the default export; Hindi and Tamil UI overrides live in ./locales/.
import { app } from "./app";
import { auth } from "./auth";
import { care } from "./care";
import { chat, conversation } from "./chat";
import { checkPhoto } from "./check-photo";
import { common } from "./common";
import { demo } from "./demo";
import { detail } from "./detail";
import { errors } from "./errors";
import { health } from "./health";
import { header, home } from "./home";
import { install } from "./install";
import { landing } from "./landing";
import { language } from "./language";
import { explanation, medicine, medicines, panel } from "./medicines";
import { notPrescription, notPrescriptionStatus } from "./not-prescription";
import { offlineStatus } from "./offline";
import { privacy } from "./privacy";
import { reading } from "./reading";
import { saved } from "./saved";
import { scan } from "./scan";
import { settings } from "./settings";
import { share } from "./share";
import { testMenu } from "./test-menu";
import { micOffStatus, voice } from "./voice";

export const TEXT = {
  ...common,
  app,
  auth,
  care,
  chat,
  checkPhoto,
  conversation,
  demo,
  detail,
  errors,
  explanation,
  header,
  health,
  home,
  install,
  landing,
  language,
  medicine,
  medicines,
  notPrescription,
  panel,
  privacy,
  reading,
  saved,
  scan,
  settings,
  share,
  status: { notPrescription: notPrescriptionStatus, micOff: micOffStatus, offline: offlineStatus },
  testMenu,
  voice,
} as const;
