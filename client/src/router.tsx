import { createBrowserRouter, redirect } from "react-router";
import { AuthLayout } from "./routes/AuthLayout";
import {
  AppPlaceholderPage,
  appAction,
  appLoader,
} from "./routes/AppPlaceholderPage";
import { ForgotPasswordPage, forgotPasswordAction } from "./routes/ForgotPasswordPage";
import { LoginPage, loginAction } from "./routes/LoginPage";
import { ProfilePage, profileLoader } from "./routes/ProfilePage";
import { RegisterPage, registerAction } from "./routes/RegisterPage";
import { ResetPasswordPage, resetPasswordAction } from "./routes/ResetPasswordPage";
import { RouteErrorPage } from "./routes/RouteErrorPage";
import { SettingsPage, settingsLoader } from "./routes/SettingsPage";
import { StatusPage, statusLoader } from "./routes/StatusPage";
import { VerifyCodePage, verifyCodeAction } from "./routes/VerifyCodePage";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: AppPlaceholderPage,
    loader: appLoader,
    action: appAction,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/auth",
    Component: AuthLayout,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "login",
        Component: LoginPage,
        action: loginAction,
      },
      {
        path: "register",
        Component: RegisterPage,
        action: registerAction,
      },
      {
        path: "forgot-password",
        Component: ForgotPasswordPage,
        action: forgotPasswordAction,
      },
      {
        path: "verify",
        Component: VerifyCodePage,
        action: verifyCodeAction,
      },
      {
        path: "reset-password",
        Component: ResetPasswordPage,
        action: resetPasswordAction,
      },
    ],
  },
  {
    path: "/profile/:userId",
    Component: ProfilePage,
    loader: profileLoader,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/profile",
    Component: ProfilePage,
    loader: profileLoader,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/status",
    Component: StatusPage,
    loader: statusLoader,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/settings",
    Component: SettingsPage,
    loader: settingsLoader,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "*",
    loader: () => redirect("/auth/login"),
    errorElement: <RouteErrorPage />,
  },
]);
