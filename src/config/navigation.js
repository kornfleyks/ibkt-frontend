import { DashboardIcon, PetsIcon, AssignmentIcon, VolunteerActivismIcon, FavoriteIcon, CheckCircleIcon, GroupIcon, HistoryIcon, SettingsIcon, ChatBubbleOutlineIcon, LinkIcon, PersonIcon, SecurityIcon } from "../components/icons";
//import PersonIcon from "@mui/icons-material/PersonOutlined";

export const navigationItems = [
    {
        title: "Dashboard",
        path: "/dashboard",
        icon: DashboardIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Cats",
        path: "/cats",
        icon: PetsIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Updates to review",
        path: "/updates",
        icon: ChatBubbleOutlineIcon,
        roles: ["Admin"]
    },
    // {
    //     title: "Adopters",
    //     path: "/adopters",
    //     icon: PersonIcon,
    //     roles: ["Admin", "Volunteer"]
    // },
    {
        title: "Active Applications",
        path: "/active-applications",
        icon: AssignmentIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Matching",
        path: "/matching",
        icon: FavoriteIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Adoptions",
        path: "/adoptions",
        icon: VolunteerActivismIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Tasks",
        path: "/tasks",
        icon: CheckCircleIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Forms",
        path: "/forms",
        icon: LinkIcon,
        roles: ["Admin", "Volunteer"]
    },
    {
        title: "Rescue Partners",
        path: "/rescuers",
        icon: SecurityIcon,
        roles: ["Admin"]
    },
    {
        title: "Fosters",
        path: "/fosters",
        icon: PersonIcon,
        roles: ["Admin"]
    },
    {
        title: "Users",
        path: "/users",
        icon: GroupIcon,
        roles: ["Admin"]
    },
    {
        title: "Activity Log",
        path: "/activity",
        icon: HistoryIcon,
        roles: ["Admin"]
    },
    {
        title: "App Settings",
        path: "/settings",
        icon: SettingsIcon,
        // Super Admin only (roleSatisfies doesn't widen this the way it
        // would for roles: ["Admin"] - a regular Admin does not match).
        roles: ["Super Admin"]
    },
    {
        title: "Client Review",
        path: "/client-review",
        icon: ChatBubbleOutlineIcon,
        roles: ["Super Admin"]
    }
];
