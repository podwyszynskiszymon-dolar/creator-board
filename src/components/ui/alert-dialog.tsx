"use client";

import { AlertDialog } from "szym-ui";

/**
 * A question that must be answered (szym-ui's AlertDialog): unlike a normal
 * dialog, a click outside does not close it. Use it as
 * `import * as AlertDialog from "@/components/ui/alert-dialog"`.
 */
export const { Root, Trigger, Content, Title, Description, Footer, Cancel } = AlertDialog;
