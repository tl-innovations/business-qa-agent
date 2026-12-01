/**
 * Mantine components as TanStack Router links, so `to`, `params` and `search` stay type-checked
 * against the route tree (Mantine's `component={Link}` loses those types).
 */

import {
  Anchor,
  Button,
  NavLink,
  UnstyledButton,
  type AnchorProps,
  type ButtonProps,
  type NavLinkProps,
  type UnstyledButtonProps,
} from '@mantine/core';
import { createLink } from '@tanstack/react-router';
import type { ComponentPropsWithRef } from 'react';

type AnchorBase = AnchorProps & Omit<ComponentPropsWithRef<'a'>, keyof AnchorProps>;

export const AnchorLink = createLink((props: AnchorBase) => <Anchor component="a" {...props} />);
export const ButtonLink = createLink((props: ButtonProps & Omit<ComponentPropsWithRef<'a'>, keyof ButtonProps>) => (
  <Button component="a" {...props} />
));
export const NavLinkLink = createLink((props: NavLinkProps & Omit<ComponentPropsWithRef<'a'>, keyof NavLinkProps>) => (
  <NavLink component="a" {...props} />
));
export const UnstyledLink = createLink(
  (props: UnstyledButtonProps & Omit<ComponentPropsWithRef<'a'>, keyof UnstyledButtonProps>) => (
    <UnstyledButton component="a" {...props} />
  ),
);
