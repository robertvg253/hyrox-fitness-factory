'use client'

import React, { createContext, useContext, useState, useCallback } from 'react'

export const DEFAULT_RIGHT_DOCK_WIDTH = 'clamp(300px, 30vw, 420px)'

interface AdminLayoutContextValue {
  isSidebarCollapsed: boolean
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebar: () => void
  isRightDockOpen: boolean
  setRightDockOpen: (open: boolean) => void
  rightDockWidth: string
  setRightDockWidth: (width: string) => void
}

const AdminLayoutContext = createContext<AdminLayoutContextValue>({
  isSidebarCollapsed: false,
  setSidebarCollapsed: () => {},
  toggleSidebar: () => {},
  isRightDockOpen: false,
  setRightDockOpen: () => {},
  rightDockWidth: '0px',
  setRightDockWidth: () => {},
})

export function AdminLayoutProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isRightDockOpen, setIsRightDockOpen] = useState(false)
  const [rightDockWidth, setRightDockWidthState] = useState<string>('0px')

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed)
  }, [])

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev)
  }, [])

  const setRightDockOpen = useCallback((open: boolean) => {
    setIsRightDockOpen(open)
    setIsSidebarCollapsed(open)
    setRightDockWidthState(open ? DEFAULT_RIGHT_DOCK_WIDTH : '0px')
  }, [])

  const setRightDockWidth = useCallback((width: string) => {
    setRightDockWidthState(width)
  }, [])

  return (
    <AdminLayoutContext.Provider
      value={{
        isSidebarCollapsed,
        setSidebarCollapsed,
        toggleSidebar,
        isRightDockOpen,
        setRightDockOpen,
        rightDockWidth,
        setRightDockWidth,
      }}
    >
      {children}
    </AdminLayoutContext.Provider>
  )
}

export function AdminMainContainer({
  children,
}: {
  children: React.ReactNode
}) {
  const { isRightDockOpen } = useAdminLayout()

  return (
    <main
      className={`flex-1 overflow-y-auto relative bg-transparent transition-all duration-300 ease-in-out ${
        isRightDockOpen
          ? 'md:mr-[clamp(300px,30vw,420px)]'
          : 'md:mr-0'
      }`}
    >
      {children}
    </main>
  )
}

export function useAdminLayout() {
  return useContext(AdminLayoutContext)
}
