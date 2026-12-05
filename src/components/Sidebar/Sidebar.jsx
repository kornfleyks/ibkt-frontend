import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTheme } from "@mui/material/styles";
import Collapse from "@mui/material/Collapse";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

import { useLayout } from "../../context/LayoutContext";
import useAuth from "../../hooks/useAuth";

import { getAccessibleNavItems } from "../../utils/navigationAccess";
import { NAVIGATION_GROUPS } from "../../config/navigation";

import SidebarFooter from "../SidebarFooter/SidebarFooter";
import MondayUsageCounter from "../Common/MondayUsageCounter";
import DatabaseUsageCounter from "../Common/DatabaseUsageCounter";

// The menu items in sections: the items without a group (the Dashboard) first, then
// each group with its label. `items` is in the order of the config. Result:
// [{ group: undefined | "journey" | ..., items: [...] }].
function sectionsOf(items) {
  const sections = [];

  for (const item of items) {
    const last = sections[sections.length - 1];

    if (last && last.group === item.group) last.items.push(item);
    else sections.push({ group: item.group, items: [item] });
  }

  return sections;
}

// The group of the page that is open: its items are never hidden behind a closed label.
function activeGroupOf(items, pathname) {
  return items.find((item) => pathname === item.path || pathname.startsWith(`${item.path}/`))?.group;
}

function Sidebar() {
  const theme = useTheme();
  const { pathname } = useLocation();

  const { sidebarOpen, setSidebarOpen } = useLayout();

  const { user, isSuperAdmin } = useAuth();

  function handleNavigation() {
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }

  const visibleItems = getAccessibleNavItems(user);
  const sections = sectionsOf(visibleItems);
  const activeGroup = activeGroupOf(visibleItems, pathname);

  // The groups (The journey, Daily work, Admin) are closed until someone opens them,
  // except the one that holds the open page. `choice` keeps what the person chose
  // for each group; the choice for the group of a new page is dropped when the page
  // changes, so that group shows its page.
  const [state, setState] = useState({ path: pathname, choice: {} });

  if (state.path !== pathname) {
    setState((current) => ({ path: pathname, choice: { ...current.choice, ...(activeGroup ? { [activeGroup]: undefined } : {}) } }));
  }

  const isOpen = (group) => state.choice[group] ?? group === activeGroup;

  function toggle(group) {
    setState((current) => ({ ...current, choice: { ...current.choice, [group]: !isOpen(group) } }));
  }

  // Request counters (Monday API, database), for Super Admins - every
  // environment, not just development.
  const showMondayUsage = isSuperAdmin;

  function renderLink(item) {
    const Icon = item.icon;

    return (
      <NavLink
        key={item.path}
        to={item.path}
        onClick={handleNavigation}
        style={({ isActive }) => ({
          color: "inherit",
          textDecoration: "none",
          padding: "10px",
          borderRadius: theme.shape.borderRadius,
          // Vibe selected state: selected fill, with primary-blue text
          // in light mode (in dark, blue on the dark-blue fill is
          // unreadable, so the text stays the normal colour).
          background: isActive ? theme.palette.action.selected : "transparent",
          ...(isActive && theme.palette.mode === "light" && { color: theme.palette.primary.main }),
          display: "flex",
          alignItems: "center",
          gap: sidebarOpen ? "12px" : "0",
          justifyContent: sidebarOpen ? "flex-start" : "center",
        })}
      >
        <Icon />
        {sidebarOpen && <span>{item.title}</span>}
      </NavLink>
    );
  }

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* The Oriel logo is in the header, so the sidebar starts with the menu. */}
      <nav
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "15px",
          marginTop: "30px",
        }}
      >
        {sections.map((section) => {
          // No group: always shown (the Dashboard).
          if (!section.group) return section.items.map(renderLink);

          // While the sidebar shows only icons there is no label to open, so every
          // item is shown, with a thin line between the groups.
          if (!sidebarOpen) {
            return (
              <div key={section.group} style={{ display: "contents" }}>
                <hr style={{ width: "60%", margin: "5px auto", border: 0, borderTop: `1px solid ${theme.palette.divider}` }} />
                {section.items.map(renderLink)}
              </div>
            );
          }

          const open = isOpen(section.group);
          const panelId = `sidebar-group-${section.group}`;

          return (
            <div key={section.group}>
              <button
                type="button"
                onClick={() => toggle(section.group)}
                aria-expanded={open}
                aria-controls={panelId}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 10px",
                  background: "transparent",
                  border: 0,
                  borderRadius: theme.shape.borderRadius,
                  cursor: "pointer",
                  font: "inherit",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: theme.palette.text.secondary,
                }}
              >
                <span>{NAVIGATION_GROUPS[section.group]}</span>
                <ExpandMoreIcon fontSize="small" style={{ transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "none" }} />
              </button>

              <Collapse in={open} timeout="auto" unmountOnExit id={panelId}>
                <div style={{ display: "flex", flexDirection: "column", gap: "15px", paddingTop: "8px" }}>{section.items.map(renderLink)}</div>
              </Collapse>
            </div>
          );
        })}
      </nav>
      {showMondayUsage && (
        <>
          <MondayUsageCounter collapsed={!sidebarOpen} />
          <DatabaseUsageCounter collapsed={!sidebarOpen} />
        </>
      )}
      <SidebarFooter />
    </div>
  );
}

export default Sidebar;
