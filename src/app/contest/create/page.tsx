import { CreateContestForm } from "@/components/contest/CreateContestForm";

export default function CreateContestPage() {
  return (
    <div className="container mx-auto py-4 sm:py-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-5 px-4 sm:mb-8 sm:px-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Create a contest
          </h1>
          <p className="text-muted-foreground mt-2">
            Pick a game, set the price per square, and choose how winners get
            paid.
          </p>
        </div>
        <CreateContestForm />
      </div>
    </div>
  );
}
