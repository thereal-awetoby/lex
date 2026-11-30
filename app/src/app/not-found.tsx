import { Message } from "@/components/Message";
export default function NotFound() {
  return (
    <Message
      title="This page doesn’t exist"
      text="Mandates live at /m/ and their number, receipts at /r/ and theirs."
    />
  );
}
