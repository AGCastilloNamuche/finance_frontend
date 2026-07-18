import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, RouterProvider, Outlet } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout";
import DefaultLayout from "../../layouts/DefaultLayout";
import Login from "../../pages/Login";
import ResetPassword from "../../pages/ResetPassword";
import Onboarding from "../../pages/Onboarding";
import { AuthGuard, GuestGuard } from "./guards";

const Accounts = lazy(() => import("../../pages/Accounts"));
const CreditProfile = lazy(() => import("../../pages/CreditProfile"));
const Debts = lazy(() => import("../../pages/Debts"));
const Home = lazy(() => import("../../pages/Home"));
const Investments = lazy(() => import("../../pages/Investments"));
const Integrations = lazy(() => import("../../pages/Integrations"));
const MovementReview = lazy(() => import("../../pages/MovementReview"));
const MonthlyBudget = lazy(() => import("../../pages/MonthlyBudget"));
const Savings = lazy(() => import("../../pages/Savings"));
const Signup = lazy(() => import("../../pages/Signup"));

const withSuspense = (element: ReactNode) => (
  <Suspense fallback={<div className="route-loading">Cargando...</div>}>
    {element}
  </Suspense>
);

const router = createBrowserRouter([
  {
    path: "/",
    element: <Navigate to="/login" replace />,
  },
  {
    element: (
      <GuestGuard>
        <AuthLayout />
      </GuestGuard>
    ),
    children: [
      {
        path: "/login",
        element: <Login />,
      },
      {
        path: "/signup",
        element: withSuspense(<Signup />),
      },
      {
        path: "/reset-password",
        element: <ResetPassword />,
      },
    ],
  },
  {
    element: (
      <AuthGuard>
        <Outlet />
      </AuthGuard>
    ),
    children: [
      {
        path: "/onboarding",
        element: <Onboarding />,
      },
      {
        element: <DefaultLayout />,
        children: [
          {
            path: "/home",
            element: withSuspense(<Home />),
          },
          {
            path: "/budget/monthly",
            element: withSuspense(<MonthlyBudget />),
          },
          {
            path: "/debts",
            element: withSuspense(<Debts />),
          },
          {
            path: "/accounts",
            element: withSuspense(<Accounts />),
          },
          {
            path: "/savings",
            element: withSuspense(<Savings />),
          },
          {
            path: "/investments",
            element: withSuspense(<Investments />),
          },
          {
            path: "/credit-profile",
            element: withSuspense(<CreditProfile />),
          },
          {
            path: "/settings",
            element: withSuspense(<Integrations />),
          },
          {
            path: "/movement-review/:candidateId",
            element: withSuspense(<MovementReview />),
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <Navigate to="/login" replace />,
  },
]);

function AppRouter() {
  return <RouterProvider router={router} />;
}

export default AppRouter;
