import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { SessionExpiredDialog } from '@/features/auth/components/SessionExpiredDialog'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export function RootLayout() {
  return (
    <>
      <ScrollToTop />
      <Outlet />
      <SessionExpiredDialog />
    </>
  )
}
