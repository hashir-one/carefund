import { CampaignStatus, DonationStatus, Prisma } from "@prisma/client";

export type CaptureResult =
  | { status: "not_found" }
  | { status: "already_captured"; campaignId: string; donationId: string }
  | {
      status: "captured";
      campaignId: string;
      donationId: string;
      raisedAmount: number;
      campaignStatus: CampaignStatus;
    };

export async function captureDonationInTx(
  tx: Prisma.TransactionClient,
  params: { razorpayOrderId: string; razorpayPaymentId?: string | null }
): Promise<CaptureResult> {
  const donation = await tx.donation.findUnique({
    where: { razorpayOrderId: params.razorpayOrderId },
  });

  if (!donation) {
    return { status: "not_found" };
  }

  if (donation.status === DonationStatus.CAPTURED) {
    return {
      status: "already_captured",
      campaignId: donation.campaignId,
      donationId: donation.id,
    };
  }

  const updateData: Prisma.DonationUpdateManyMutationInput = {
    status: DonationStatus.CAPTURED,
  };
  if (params.razorpayPaymentId && !donation.razorpayPaymentId) {
    updateData.razorpayPaymentId = params.razorpayPaymentId;
  }

  // Atomic conditional guard ensures concurrent webhook + /verify requests never double-increment
  const updated = await tx.donation.updateMany({
    where: {
      id: donation.id,
      status: { not: DonationStatus.CAPTURED },
    },
    data: updateData,
  });

  if (updated.count === 0) {
    return {
      status: "already_captured",
      campaignId: donation.campaignId,
      donationId: donation.id,
    };
  }

  const campaign = await tx.campaign.update({
    where: { id: donation.campaignId },
    data: {
      raisedAmount: { increment: donation.amount },
    },
  });

  let finalStatus = campaign.status;
  if (campaign.raisedAmount >= campaign.targetAmount && campaign.status === CampaignStatus.ACTIVE) {
    const completed = await tx.campaign.update({
      where: { id: campaign.id },
      data: { status: CampaignStatus.COMPLETED },
    });
    finalStatus = completed.status;
  }

  return {
    status: "captured",
    campaignId: campaign.id,
    donationId: donation.id,
    raisedAmount: campaign.raisedAmount,
    campaignStatus: finalStatus,
  };
}

export async function failDonationInTx(
  tx: Prisma.TransactionClient,
  params: { razorpayOrderId: string; razorpayPaymentId?: string | null }
): Promise<{ updated: boolean }> {
  const donation = await tx.donation.findUnique({
    where: { razorpayOrderId: params.razorpayOrderId },
  });

  if (!donation || donation.status !== DonationStatus.PENDING) {
    return { updated: false };
  }

  const result = await tx.donation.updateMany({
    where: {
      id: donation.id,
      status: DonationStatus.PENDING,
    },
    data: {
      status: DonationStatus.FAILED,
      ...(params.razorpayPaymentId && !donation.razorpayPaymentId
        ? { razorpayPaymentId: params.razorpayPaymentId }
        : {}),
    },
  });

  return { updated: result.count > 0 };
}
