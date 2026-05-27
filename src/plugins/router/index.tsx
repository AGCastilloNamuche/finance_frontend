import { createBrowserRouter, Navigate, RouterProvider, Outlet } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout";
import DefaultLayout from "../../layouts/DefaultLayout";
import Debts from "../../pages/Debts";
import Home from "../../pages/Home";
import Login from "../../pages/Login";
import MonthlyBudget from "../../pages/MonthlyBudget";
import ResetPassword from "../../pages/ResetPassword";
import Signup from "../../pages/Signup";
import Onboarding from "../../pages/Onboarding";
import { AuthGuard, GuestGuard } from "./guards";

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
        element: <Signup />,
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
            element: <Home />,
          },
          {
            path: "/budget/monthly",
            element: <MonthlyBudget />,
          },
          {
            path: "/debts",
            element: <Debts />,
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
