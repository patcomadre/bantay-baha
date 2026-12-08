// Shows "Dashboard" instead of "Log in" in the top bar when someone is logged in.
import { session } from './api.js';

export function initNav() {
  const loggedIn = Boolean(session.token);
  const dash = document.getElementById('nav-dashboard');
  const login = document.getElementById('nav-login');
  if (dash) dash.hidden = !loggedIn;
  if (login) login.hidden = loggedIn;
}
