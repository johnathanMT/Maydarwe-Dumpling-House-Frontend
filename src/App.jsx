import { lazy, Suspense, useState } from 'react';
import { LazyMotion, MotionConfig } from 'framer-motion';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import Layout from './components/layout/Layout';
import RouteError from './components/ui/RouteError';
import RootError from './components/ui/RootError';
import { UiProvider } from './context/UiProvider';
import { CartProvider } from './context/CartProvider';
import { MenuProvider } from './context/MenuProvider';
import { DURATION, EASE_OUT, loadMotionFeatures } from './lib/motion';

const Home = lazy(() => import('./pages/Home'));
const Menu = lazy(() => import('./pages/Menu'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Admin = lazy(() => import('./pages/Admin'));

/**
 * The site's routes. The admin page is only added when this visit is on its secret
 * path (see src/lib/adminPath.js); anywhere else it does not exist, so /admin is a 404.
 * @param {string | null} adminPath
 */
function createRouter(adminPath) {
  return createBrowserRouter([
    ...(adminPath
      ? [
          {
            // Staff-only menu management: its own screen, without the public layout.
            path: adminPath,
            element: (
              <Suspense fallback={<div className="min-h-dvh bg-ivory" aria-hidden="true" />}>
                <Admin />
              </Suspense>
            ),
            errorElement: <RootError />,
          },
        ]
      : []),
    {
      path: '/',
      element: <Layout />,
      // Last line of defence: the shell itself failed. Renders without the layout.
      errorElement: <RootError />,
      children: [
        {
          // A page failed: keep the header and footer, show a friendly message.
          errorElement: <RouteError />,
          children: [
            { index: true, element: <Home /> },
            { path: 'menu', element: <Menu /> },
            { path: 'about', element: <About /> },
            { path: 'contact', element: <Contact /> },
            { path: '*', element: <NotFound /> },
          ],
        },
      ],
    },
  ]);
}

/**
 * Root component: motion defaults, UI, menu and cart providers, and the router.
 * @param {{ adminPath?: string | null }} props `adminPath`: set when this visit is on the admin page's path.
 */
export default function App({ adminPath = null }) {
  const [router] = useState(() => createRouter(adminPath));
  return (
    // reducedMotion="user": visitors who ask their OS for less motion get fades only, no movement.
    <MotionConfig reducedMotion="user" transition={{ duration: DURATION.ui, ease: EASE_OUT }}>
      {/* `strict` forbids the heavy `motion.*` components; use the light `m.*` ones. */}
      <LazyMotion features={loadMotionFeatures} strict>
        <UiProvider>
          <MenuProvider>
            <CartProvider>
              <RouterProvider router={router} />
            </CartProvider>
          </MenuProvider>
        </UiProvider>
      </LazyMotion>
    </MotionConfig>
  );
}
