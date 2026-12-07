import SingleType from "../changing types/SingleType";
import normalTypeImgActive from "../../../../assets/normaldeliveryactive.png";

function DeliveryMethodsTypes({
  currentType,
  setCurrentType,
  subMethods = [],
}) {
  console.log(subMethods);
  return (
    <div className="flex deliver-types my-4 justify-center  gap-6 ">
      {(subMethods || []).map((method) =>
        method.is_available == true ? (
          <SingleType
            key={method.id}
            text={method.name}
            mainImg={method.image}
            activeImg={normalTypeImgActive}
            value={method.id}
            currentType={currentType}
            setCurrentType={setCurrentType}
          />
        ) : null,
      )}
    </div>
  );
}

export default DeliveryMethodsTypes;
