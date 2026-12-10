import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import AppLayout from "../layouts/AppLayout/AppLayout";
import CatWorkspace from "../pages/CatWorkspace";
import ActiveApplicationWorkspace from "../pages/ActiveApplications/ActiveApplicationWorkspace";
import Dashboard from "../pages/Dashboard";
import Debriefs from "../pages/Debriefs";
import DebriefPage from "../pages/DebriefPage";
import Cats from "../pages/Cats";
import Adopters from "../pages/Adopters";
import ActiveApplications from "../pages/ActiveApplications";
import Adoptions from "../pages/Adoptions";
import Flights from "../pages/Flights/Flights";
import FlightDetail from "../pages/Flights/FlightDetail";
import FlightDatePage from "../pages/ApplicantLinks/FlightDatePage";
import CollectionPage from "../pages/ApplicantLinks/CollectionPage";
import DropOffPage from "../pages/ApplicantLinks/DropOffPage";
import AdoptionDetail from "../pages/Adoptions/AdoptionDetail";
import Matching from "../pages/Matching";
import Tasks from "../pages/Tasks";
import Users from "../pages/Users";
import Forms from "../pages/Forms";
import Rescuers from "../pages/Rescuers";
import Fosters from "../pages/Fosters";
import ActivityLog from "../pages/ActivityLog";
import AppSettings from "../pages/AppSettings";
import ReviewItems from "../pages/ReviewItems/ReviewItems";
import Account from "../pages/Account";
import Login from "../pages/Login/Login";
import Register from "../pages/Register";
import ForgotPassword from "../pages/ForgotPassword";
import ResetPassword from "../pages/ResetPassword";
import BecomeRescuer from "../pages/BecomeRescuer";
import SharedAddCat from "../pages/SharedAddCat";
import RescuerAgreement from "../pages/RescuerAgreement";
import BecomeFoster from "../pages/BecomeFoster";
import PublicForm from "../pages/PublicForm";
import Form2Page from "../pages/ApplicantLinks/Form2Page";
import ReferencePage from "../pages/ApplicantLinks/ReferencePage";
import HomeVideoPage from "../pages/ApplicantLinks/HomeVideoPage";
import GoingHomePage from "../pages/ApplicantLinks/GoingHomePage";
import ContractPage from "../pages/ApplicantLinks/ContractPage";
import RescuerGoingHome from "../pages/RescuerGoingHome";
import RescuerLogin from "../pages/RescuerLogin";
import RescuerSetPassword from "../pages/RescuerSetPassword";
import RescuerCats from "../pages/RescuerCats";
import RescuerAddCat from "../pages/RescuerAddCat";
import RescuerCatForm from "../pages/RescuerCatForm";
import FosterCatForm from "../pages/FosterCatForm";
import CatCheckIn from "../pages/CatCheckIn";
import UpdatesToReview from "../pages/UpdatesToReview";
import FosterLogin from "../pages/FosterLogin";
import FosterSetPassword from "../pages/FosterSetPassword";
import FosterCats from "../pages/FosterCats";
import FosterProfile from "../pages/FosterProfile";
import Forbidden from "../pages/Forbidden";

import ProtectedRoute from "../components/ProtectedRoute";
import RescuerRoute from "../components/RescuerRoute";
import FosterRoute from "../components/FosterRoute";
import PortalLayout from "../layouts/PortalLayout/PortalLayout";

function AppRoutes() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        {/* Public */}

        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/become-a-rescuer" element={<BecomeRescuer />} />
        <Route path="/become-a-rescuer/:code" element={<BecomeRescuer />} />
        <Route path="/rescuer-agreement/:code" element={<RescuerAgreement />} />
        <Route path="/add-cat/:code" element={<SharedAddCat />} />
        <Route path="/cat-form/:code" element={<FosterCatForm />} />
        <Route path="/cat-update/:code" element={<CatCheckIn />} />
        <Route path="/forms/:formKey" element={<PublicForm />} />
        <Route path="/apply/details/:code" element={<Form2Page />} />
        <Route path="/reference/:code" element={<ReferencePage />} />
        <Route path="/home-video/:code" element={<HomeVideoPage />} />
        <Route path="/going-home/:code" element={<GoingHomePage />} />
        <Route path="/contract/:code" element={<ContractPage />} />
        <Route path="/flight-date/:code" element={<FlightDatePage />} />
        <Route path="/collection/:code" element={<CollectionPage />} />
        <Route path="/drop-off/:code" element={<DropOffPage />} />
        <Route path="/rescuer/login" element={<RescuerLogin />} />
        <Route path="/rescuer/set-password" element={<RescuerSetPassword />} />
        <Route path="/become-a-foster" element={<BecomeFoster />} />
        <Route path="/foster/login" element={<FosterLogin />} />
        <Route path="/foster/set-password" element={<FosterSetPassword />} />

        {/* Foster portal (Foster role only) */}

        <Route
          path="/foster"
          element={
            <FosterRoute>
              <PortalLayout>
                <FosterCats />
              </PortalLayout>
            </FosterRoute>
          }
        />

        <Route
          path="/foster/cats/:id/profile"
          element={
            <FosterRoute>
              <PortalLayout>
                <FosterProfile />
              </PortalLayout>
            </FosterRoute>
          }
        />

        {/* Rescuer portal (Rescuer role only) */}

        <Route
          path="/rescuer"
          element={
            <RescuerRoute>
              <PortalLayout>
                <RescuerCats />
              </PortalLayout>
            </RescuerRoute>
          }
        />

        <Route
          path="/rescuer/add-cat"
          element={
            <RescuerRoute>
              <PortalLayout>
                <RescuerAddCat />
              </PortalLayout>
            </RescuerRoute>
          }
        />

        <Route
          path="/rescuer/cats/:id/form"
          element={
            <RescuerRoute>
              <PortalLayout>
                <RescuerCatForm />
              </PortalLayout>
            </RescuerRoute>
          }
        />

        <Route
          path="/rescuer/cats/:id/going-home"
          element={
            <RescuerRoute>
              <PortalLayout>
                <RescuerGoingHome />
              </PortalLayout>
            </RescuerRoute>
          }
        />

        {/* Protected */}

        <Route
          path="/debriefs"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <Debriefs />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/debriefs/:id"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <DebriefPage />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute
              roles={["Admin", "Volunteer"]}
            >
              <AppLayout>
                <Dashboard />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/cats"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <Cats />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/cats/:id"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <CatWorkspace />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/adopters"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <Adopters />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/active-applications/:id"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <ActiveApplicationWorkspace />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/active-applications"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <ActiveApplications />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/forms"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <Forms />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/rescuers"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <Rescuers />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/fosters"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <Fosters />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/matching"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <Matching />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/adoptions/:id"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <AdoptionDetail />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/adoptions"
          element={
            <ProtectedRoute roles={["Admin", "Volunteer"]}>
              <AppLayout>
                <Adoptions />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/flights"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <Flights />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/flights/:id"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <FlightDetail />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/tasks"
          element={
            <ProtectedRoute
              roles={["Admin", "Volunteer"]}
            >
              <AppLayout>
                <Tasks />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/users"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <Users />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/updates"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <UpdatesToReview />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/activity"
          element={
            <ProtectedRoute roles={["Admin"]}>
              <AppLayout>
                <ActivityLog />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <ProtectedRoute roles={["Super Admin"]}>
              <AppLayout>
                <AppSettings />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/client-review"
          element={
            <ProtectedRoute roles={["Super Admin"]}>
              <AppLayout>
                <ReviewItems />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/account"
          element={
            <ProtectedRoute
              roles={["Admin", "Volunteer"]}
            >
              <AppLayout>
                <Account />
              </AppLayout>
            </ProtectedRoute>
          }
        />

        {/* Redirects */}

        <Route path="/forbidden" element={<Forbidden />} />

        <Route path="/" element={<Navigate to="/dashboard" replace />} />

        {/* 404 */}

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;
