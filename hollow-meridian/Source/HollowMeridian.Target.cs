using UnrealBuildTool;

public class HollowMeridianTarget : TargetRules
{
	public HollowMeridianTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("HollowMeridian");
	}
}
