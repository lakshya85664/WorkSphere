"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { apiRequest, type Organization } from "@/lib/api";
import { useAuth } from "@/context/auth-context";

type OrganizationContextValue = {
  organizations: Organization[];
  selectedOrganization: Organization | null;
  loading: boolean;
  error: string | null;
  selectOrganization: (organizationId: string) => void;
  createOrganization: (
    name: string,
    description?: string
  ) => Promise<Organization>;
  refreshOrganizations: () => Promise<void>;
};

const OrganizationContext = createContext<
  OrganizationContextValue | undefined
>(undefined);

const STORAGE_KEY = "worksphere_selected_organization";

export function OrganizationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrganization, setSelectedOrganization] =
    useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshOrganizations = useCallback(async () => {
    if (!user) {
      setOrganizations([]);
      setSelectedOrganization(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await apiRequest<{
        organizations: Organization[];
      }>("/organizations");

      const organizationList = result.organizations ?? [];

      setOrganizations(organizationList);

      const savedId = localStorage.getItem(STORAGE_KEY);

      const savedOrganization = organizationList.find(
        (organization) => organization.id === savedId
      );

      const nextOrganization =
        savedOrganization ?? organizationList[0] ?? null;

      setSelectedOrganization(nextOrganization);

      if (nextOrganization) {
        localStorage.setItem(STORAGE_KEY, nextOrganization.id);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load organizations."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshOrganizations();
  }, [refreshOrganizations]);

  const selectOrganization = useCallback(
    (organizationId: string) => {
      const organization = organizations.find(
        (item) => item.id === organizationId
      );

      if (!organization) return;

      setSelectedOrganization(organization);
      localStorage.setItem(STORAGE_KEY, organization.id);
    },
    [organizations]
  );

  const createOrganization = useCallback(
    async (name: string, description?: string) => {
      const result = await apiRequest<{
        organization: Organization;
        membership: unknown;
      }>("/organizations", {
        method: "POST",
        body: JSON.stringify({
          name,
          description: description || undefined,
        }),
      });

      const organization = result.organization;

      setOrganizations((current) => [
        organization,
        ...current.filter((item) => item.id !== organization.id),
      ]);

      setSelectedOrganization(organization);
      localStorage.setItem(STORAGE_KEY, organization.id);
      setError(null);

      return organization;
    },
    []
  );

  useEffect(() => {
    if (!user) {
      setOrganizations([]);
      setSelectedOrganization(null);
      localStorage.removeItem(STORAGE_KEY);
      setLoading(false);
    }
  }, [user]);

  return (
    <OrganizationContext.Provider
      value={{
        organizations,
        selectedOrganization,
        loading,
        error,
        selectOrganization,
        createOrganization,
        refreshOrganizations,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);

  if (!context) {
    throw new Error(
      "useOrganization must be used inside OrganizationProvider"
    );
  }

  return context;
}