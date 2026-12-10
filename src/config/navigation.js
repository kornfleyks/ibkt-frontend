import { DashboardIcon, PetsIcon, AssignmentIcon, VolunteerActivismIcon, FlightTakeoffIcon, FavoriteIcon, CheckCircleIcon, GroupIcon, HistoryIcon, SettingsIcon, ChatBubbleOutlineIcon, LinkIcon, PersonIcon, SecurityIcon } from "../components/icons";

// The left menu, in the order of the journey of a cat (client, 2 Dec 2026), in three
// groups with a small label above each. An item without a group (the Dashboard) comes
// first and has no label. The same list is the phone menu, global search's pages and
// the access check, so the order here is the order everywhere.
//   journey  Rescue Partners (step 1), Cats (2), Fosters, Applications (3), Matching (4),
//            Adoptions (travel, arrival and follow-up, steps 5 to 7)
//   daily    the work of every day
//   admin    for Mia and the Admins only
export const NAVIGATION_GROUPS = {
    journey: "The journey",
    daily: "Daily work",
    admin: "Admin"
};

export const navigationItems = [
    {
        title: "Dashboard",
        path: "/dashboard",
        icon: DashboardIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Rescue Partners",
        path: "/rescuers",
        icon: SecurityIcon,
        group: "journey",
        roles: ["Admin"]
    },
    {
        title: "Cats",
        path: "/cats",
        icon: PetsIcon,
        group: "journey",
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Fosters",
        path: "/fosters",
        icon: PersonIcon,
        group: "journey",
        roles: ["Admin"]
    },
    // {
    //     title: "Adopters",
    //     path: "/adopters",
    //     icon: PersonIcon,
    //     roles: ["Admin", "Volunteer"]
    // },
    {
        // Renamed from "Active Applications" (client, 2 Dec 2026); the address stays.
        title: "Applications",
        path: "/active-applications",
        icon: AssignmentIcon,
        group: "journey",
        roles: ["Admin", "Volunteer"]
    },
    {
        // Every Admin and Volunteer reads every debrief (client, 10 Dec 2026).
        title: "Debriefs",
        path: "/debriefs",
        icon: ChatBubbleOutlineIcon,
        group: "journey",
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Matching",
        path: "/matching",
        icon: FavoriteIcon,
        group: "journey",
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Adoptions",
        path: "/adoptions",
        icon: VolunteerActivismIcon,
        group: "journey",
        roles: ["Admin", "Volunteer"]
    },
    {
        // Flights (client brief, 30 Nov 2026, section 5): Mia plans a flight for several cats.
        title: "Flights",
        path: "/flights",
        icon: FlightTakeoffIcon,
        group: "journey",
        roles: ["Admin"]
    },
    {
        title: "Tasks",
        path: "/tasks",
        icon: CheckCircleIcon,
        group: "daily",
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Forms",
        path: "/forms",
        icon: LinkIcon,
        group: "daily",
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Updates to review",
        path: "/updates",
        icon: ChatBubbleOutlineIcon,
        group: "daily",
        roles: ["Admin"]
    },
    {
        title: "Users",
        path: "/users",
        icon: GroupIcon,
        group: "admin",
        roles: ["Admin"]
    },
    {
        title: "Activity Log",
        path: "/activity",
        icon: HistoryIcon,
        group: "admin",
        roles: ["Admin"]
    },
    {
        title: "App Settings",
        path: "/settings",
        icon: SettingsIcon,
        group: "admin",
        // Super Admin only (roleSatisfies doesn't widen this the way it
        // would for roles: ["Admin"] - a regular Admin does not match).
        roles: ["Super Admin"]
    },
    {
        title: "Client Review",
        path: "/client-review",
        icon: ChatBubbleOutlineIcon,
        group: "admin",
        roles: ["Super Admin"]
    }
];
