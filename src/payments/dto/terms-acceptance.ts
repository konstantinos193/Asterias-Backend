import { Equals, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * The box a guest must tick at the site's checkout ("I have read and accept
 * the Terms of Service, including the cancellation policy, and the Privacy
 * Policy"). Required on both guest booking routes, so a booking can no longer
 * be made without it, from the site or by calling the API directly.
 *
 * The time is not taken from the client: the service stamps it. The version
 * is the date of the legal text the guest saw (LEGAL_VERSION in
 * asterias-homes lib/legal/version.ts).
 */
export class TermsAcceptanceDto {
  @ApiProperty({ enum: [true], description: 'Must be true: the guest accepted the Terms and the Privacy Policy' })
  @Equals(true, { message: 'You must accept the Terms of Service and the Privacy Policy to book' })
  termsAccepted: true;

  @ApiProperty({ example: '2026-11-30', description: 'Version (date) of the Terms / Privacy text accepted' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'termsVersion must be a YYYY-MM-DD date' })
  termsVersion: string;
}
