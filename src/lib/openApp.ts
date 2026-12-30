import { currentUser } from "../api";
import { go } from "./router";

/** the account of the person who is signed in, or the sign-in page */
export function openApp() {
  const u = currentUser();
  go(!u ? "#/login" : u.kind === "admin" ? "#/admin" : "#/app/competitions");
}
