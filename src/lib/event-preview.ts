/** A page that is not published is shown only to the team of the organization that owns the event (or a platform admin). */
export function canPreviewEvent(platformAdmin: boolean, staffOrganizationIds: readonly string[], eventOrganizationId: string): boolean {
  return platformAdmin || staffOrganizationIds.includes(eventOrganizationId);
}
